import { Array as Arr, Context, DateTime, Effect, Layer, Option, Order, Ref, Result, Schema, Semaphore } from "effect"
import {
  CourseId,
  DiagramId,
  DiagramRevision,
  EventId,
  QuotaExceeded,
  type SessionClosed,
  SessionHandle,
  SkillId,
  type TutorEvent,
  type UnknownCourse,
  type UnknownSkill,
  WriteRefused
} from "@tutor/domain"
import { decidePatchDiagram, decideRecordBoardAction, decideShowDiagram } from "@tutor/domain/deciders/diagram"
import {
  DiagramRecordSummary,
  diagramIdFor,
  type InvalidBoardAction,
  type StaleDiagramRevision,
  UnknownDiagram
} from "@tutor/domain/diagram"
import { DiagramBody } from "@tutor/diagram/types"
import { LearnerChange, type LearnerSnapshot, LearnerTx } from "./LearnerStore.ts"

/** A diagram as a store keeps it: its metadata and its latest revision's body. */
export const StoredDiagram = Schema.Struct({ ...DiagramRecordSummary.fields, body: DiagramBody })
export type StoredDiagram = typeof StoredDiagram.Type

/** A board action once stored. Its `eventId` is what `record_check` takes as `answerRef`. */
export const RecordedAction = Schema.Struct({
  eventId: EventId,
  diagramId: DiagramId,
  revision: DiagramRevision,
  picked: Schema.Array(Schema.String),
  recordedAt: Schema.DateTimeUtcFromString
})
export type RecordedAction = typeof RecordedAction.Type

/** A checked body to show as a new diagram. The diagram's id comes from `eventId` (`diagramIdFor`). */
export const ShowDiagramInput = Schema.Struct({
  eventId: EventId,
  sessionId: SessionHandle,
  courseId: CourseId,
  skillId: SkillId,
  body: DiagramBody
})
export type ShowDiagramInput = typeof ShowDiagramInput.Type

/** A checked body to store as the next revision, if the diagram is still at `expectedRevision`. */
export const PatchDiagramInput = Schema.Struct({
  eventId: EventId,
  sessionId: SessionHandle,
  diagramId: DiagramId,
  expectedRevision: DiagramRevision,
  body: DiagramBody
})
export type PatchDiagramInput = typeof PatchDiagramInput.Type

export const RecordActionInput = Schema.Struct({
  eventId: EventId,
  sessionId: SessionHandle,
  diagramId: DiagramId,
  revision: DiagramRevision,
  picked: Schema.Array(Schema.String)
})
export type RecordActionInput = typeof RecordActionInput.Type

export type ShowRefusal = UnknownCourse | UnknownSkill | SessionClosed | WriteRefused
export type PatchRefusal = UnknownDiagram | SessionClosed | StaleDiagramRevision | WriteRefused
export type ActionRefusal = UnknownDiagram | SessionClosed | InvalidBoardAction | WriteRefused

/** A diagram quota the domain refused is a refused write, as every store reports one. */
export const refusingQuota = <E>(error: E | QuotaExceeded): Exclude<E, QuotaExceeded> | WriteRefused =>
  // instanceof can't narrow a type parameter, so the other errors are named by hand.
  error instanceof QuotaExceeded ? new WriteRefused({ reason: error }) : (error as Exclude<E, QuotaExceeded>)

/** Newest first, then by id, so a listing is stable. */
export const newestFirst: Order.Order<StoredDiagram> = Order.combine(
  Order.flip(Order.mapInput(DateTime.Order, (d: StoredDiagram) => d.updatedAt)),
  Order.flip(Order.mapInput(Order.String, (d: StoredDiagram) => d.diagramId))
)

/**
 * One learner's diagrams, bound to the caller like `LearnerStore`. Each write decides on the learner's projection,
 * appends its event (`DiagramShown`, `DiagramPatched`, `BoardActionRecorded`) and stores the body in one atomic step,
 * idempotently by `eventId`. A patch lands only on the revision it was made against.
 */
export class DiagramStore extends Context.Service<
  DiagramStore,
  {
    readonly show: (input: ShowDiagramInput) => Effect.Effect<StoredDiagram, ShowRefusal>
    readonly patch: (input: PatchDiagramInput) => Effect.Effect<StoredDiagram, PatchRefusal>
    readonly recordAction: (input: RecordActionInput) => Effect.Effect<RecordedAction, ActionRefusal>
    readonly get: (diagramId: DiagramId) => Effect.Effect<Option.Option<StoredDiagram>>
    /** A course's diagrams, newest first, or one skill's. */
    readonly listForCourse: (courseId: CourseId, skillId?: SkillId) => Effect.Effect<ReadonlyArray<StoredDiagram>>
  }
>()("@tutor/core/ports/DiagramStore") {
  /** Diagrams on a Ref beside the learner's `LearnerTx`: for core and surface tests, with no database. */
  static readonly inMemory: Layer.Layer<DiagramStore, never, LearnerTx> = Layer.effect(
    DiagramStore,
    Effect.gen(function* () {
      const tx = yield* LearnerTx
      const rows = yield* Ref.make<ReadonlyMap<DiagramId, StoredDiagram>>(new Map())
      // One write at a time: what a write decides on is the row it read.
      const lock = yield* Semaphore.make(1)

      // A retry answers with the revision it first stored, which a later patch may have passed.
      const keep = (diagram: StoredDiagram) =>
        Ref.update(rows, (all) =>
          (all.get(diagram.diagramId)?.revision ?? 0) >= diagram.revision
            ? all
            : new Map(all).set(diagram.diagramId, diagram)
        )
      const find = (diagramId: DiagramId) =>
        Effect.flatMap(Ref.get(rows), (all) =>
          Effect.fromOption(Option.fromUndefinedOr(all.get(diagramId)), () => new UnknownDiagram({ diagramId }))
        )

      /** One write through the learner's atomic boundary, answered with `reply` once its events are in. */
      const write = <I, A, E>(
        operation: string,
        input: Schema.Codec<I, unknown>,
        output: Schema.Codec<A, unknown>,
        value: I & { readonly eventId: EventId },
        decide: (before: LearnerSnapshot) => Result.Result<ReadonlyArray<TutorEvent>, E>,
        reply: (events: ReadonlyArray<TutorEvent>) => A
      ) =>
        Effect.gen(function* () {
          const json = yield* Effect.orDie(Schema.encodeEffect(Schema.toCodecJson(input))(value))
          return yield* tx.write({
            eventId: value.eventId,
            operation,
            input: json,
            output: Schema.toCodecJson(output),
            decide: (before) =>
              Result.map(decide(before), (events) => ({
                change: LearnerChange.Append({ events }),
                reply: () => reply(events)
              }))
          })
        })

      const show = (input: ShowDiagramInput) =>
        lock.withPermits(1)(
          Effect.gen(function* () {
            const diagramId = diagramIdFor(input.eventId)
            const { body, courseId, sessionId: session, skillId } = input
            const shownInCourse = Arr.filter([...(yield* Ref.get(rows)).values()], (d) => d.courseId === courseId)
            const updatedAt = yield* DateTime.now
            const stored = yield* write(
              "show_diagram",
              ShowDiagramInput,
              StoredDiagram,
              input,
              ({ projection }) =>
                Result.mapError(
                  decideShowDiagram(projection, {
                    diagramId,
                    session,
                    courseId,
                    skillId,
                    shownInCourse: shownInCourse.length
                  }),
                  refusingQuota
                ),
              (): StoredDiagram => ({ diagramId, courseId, skillId, revision: 1, updatedAt, body })
            )
            yield* keep(stored)
            return stored
          })
        )

      const patch = (input: PatchDiagramInput) =>
        lock.withPermits(1)(
          Effect.gen(function* () {
            const existing = yield* find(input.diagramId)
            const updatedAt = yield* DateTime.now
            const stored = yield* write(
              "patch_diagram",
              PatchDiagramInput,
              StoredDiagram,
              input,
              ({ projection }) =>
                Result.mapError(
                  decidePatchDiagram(projection, existing, {
                    session: input.sessionId,
                    expectedRevision: input.expectedRevision
                  }),
                  refusingQuota
                ),
              (): StoredDiagram => ({ ...existing, revision: existing.revision + 1, updatedAt, body: input.body })
            )
            yield* keep(stored)
            return stored
          })
        )

      const recordAction = (input: RecordActionInput) =>
        Effect.gen(function* () {
          const existing = yield* find(input.diagramId)
          const recordedAt = yield* DateTime.now
          return yield* write(
            "record_board_action",
            RecordActionInput,
            RecordedAction,
            input,
            ({ projection }) =>
              decideRecordBoardAction(projection, existing, {
                session: input.sessionId,
                revision: input.revision,
                picked: input.picked
              }),
            (events): RecordedAction => ({
              eventId: input.eventId,
              diagramId: input.diagramId,
              revision: input.revision,
              picked: events.flatMap((e) => (e._tag === "BoardActionRecorded" ? e.picked : [])),
              recordedAt
            })
          )
        })

      return DiagramStore.of({
        show,
        patch,
        recordAction,
        get: (diagramId) => Effect.map(Ref.get(rows), (all) => Option.fromUndefinedOr(all.get(diagramId))),
        listForCourse: (courseId, skillId) =>
          Effect.map(Ref.get(rows), (all) =>
            Arr.sort(
              Arr.filter(
                [...all.values()],
                (d) => d.courseId === courseId && (skillId === undefined || d.skillId === skillId)
              ),
              newestFirst
            )
          )
      })
    })
  )
}
