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
  StaleDiagramRevision,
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

const isQuotaExceeded = Schema.is(QuotaExceeded)

/** A diagram quota the domain refused is a refused write, as every store reports one. */
const refusingQuota = <A, E>(decided: Result.Result<A, E | QuotaExceeded>): Result.Result<A, E | WriteRefused> =>
  Result.mapError(decided, (error) => (isQuotaExceeded(error) ? new WriteRefused({ reason: error }) : error))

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
  /**
   * Diagrams over wherever their rows are kept. `changed` hears of each show and patch that went through; a replayed
   * retry tells nobody again.
   */
  static readonly over = (
    rows: DiagramRows,
    changed: (diagram: StoredDiagram) => Effect.Effect<void> = () => Effect.void
  ) => DiagramStore.of(storeOver(rows, changed))

  /** Diagrams on a Ref beside the learner's `LearnerTx`: for core and surface tests, with no database. */
  static readonly inMemory: Layer.Layer<DiagramStore, never, LearnerTx> = Layer.effect(
    DiagramStore,
    Effect.suspend(() => Effect.map(rowsInMemory, (rows) => DiagramStore.over(rows)))
  )
}

/** One write about a diagram. All of it happens in the learner's atomic write, or none of it does. */
export interface DiagramWrite<I, A, Seen, E> {
  /** Names the write, to tell a retry from another use of its `eventId`. */
  readonly operation: string
  readonly input: Schema.Codec<I, unknown>
  readonly output: Schema.Codec<A, unknown>
  readonly value: I & { readonly eventId: EventId; readonly sessionId: SessionHandle }
  /** What it reads of the diagrams before it decides. */
  readonly look: Effect.Effect<Seen, E>
  readonly decide: (
    seen: Seen,
    before: Pick<LearnerSnapshot, "projection" | "now">
  ) => Result.Result<{ readonly events: ReadonlyArray<TutorEvent>; readonly answer: A }, E>
  readonly keep: (answer: A) => Effect.Effect<void, E>
}

/** Where a learner's diagrams are kept. The rules are the domain's, so this only loads and saves. */
export interface DiagramRows {
  readonly write: <I, A, Seen, E>(
    write: DiagramWrite<I, A, Seen, E>
  ) => Effect.Effect<{ readonly answer: A; readonly replayed: boolean }, E | SessionClosed | WriteRefused>
  readonly get: DiagramStore["Service"]["get"]
  readonly listForCourse: DiagramStore["Service"]["listForCourse"]
  readonly countIn: (courseId: CourseId) => Effect.Effect<number>
  /** Keeps a diagram over its revision before. Answers false if it has moved on from that one. */
  readonly save: (diagram: StoredDiagram) => Effect.Effect<boolean>
}

const storeOver = (
  rows: DiagramRows,
  changed: (diagram: StoredDiagram) => Effect.Effect<void>
): DiagramStore["Service"] => {
  const existing = (diagramId: DiagramId) =>
    Effect.flatMap(
      rows.get(diagramId),
      Effect.fromOption(() => new UnknownDiagram({ diagramId }))
    )
  const announced = <E>(write: Effect.Effect<{ readonly answer: StoredDiagram; readonly replayed: boolean }, E>) =>
    write.pipe(
      Effect.tap(({ answer, replayed }) => (replayed ? Effect.void : changed(answer))),
      Effect.map(({ answer }) => answer)
    )
  return {
    show: (input) => {
      const { body, courseId, eventId, sessionId: session, skillId } = input
      const diagramId = diagramIdFor(eventId)
      return announced(
        rows.write<ShowDiagramInput, StoredDiagram, number, ShowRefusal>({
          operation: "show_diagram",
          input: ShowDiagramInput,
          output: StoredDiagram,
          value: input,
          look: rows.countIn(courseId),
          decide: (shownInCourse, { now, projection }) =>
            Result.map(
              refusingQuota(decideShowDiagram(projection, { diagramId, session, courseId, skillId, shownInCourse })),
              (events) => ({ events, answer: { diagramId, courseId, skillId, revision: 1, updatedAt: now, body } })
            ),
          keep: rows.save
        })
      )
    },
    patch: (input) => {
      const { body, diagramId, expectedRevision, sessionId: session } = input
      return announced(
        rows.write<PatchDiagramInput, StoredDiagram, StoredDiagram, PatchRefusal>({
          operation: "patch_diagram",
          input: PatchDiagramInput,
          output: StoredDiagram,
          value: input,
          look: existing(diagramId),
          decide: (before, { now, projection }) =>
            Result.map(
              refusingQuota(decidePatchDiagram(projection, before, { session, expectedRevision })),
              (events) => ({ events, answer: { ...before, revision: before.revision + 1, updatedAt: now, body } })
            ),
          // The revision it was made against is the guard: a patch that raced this one has moved it on.
          keep: (next) =>
            Effect.filterOrFail(
              rows.save(next),
              (saved) => saved,
              () => new StaleDiagramRevision({ diagramId, expected: expectedRevision, current: next.revision - 1 })
            )
        })
      )
    },
    recordAction: (input) => {
      const { diagramId, eventId, picked, revision, sessionId: session } = input
      return Effect.map(
        rows.write<RecordActionInput, RecordedAction, StoredDiagram, ActionRefusal>({
          operation: "record_board_action",
          input: RecordActionInput,
          output: RecordedAction,
          value: input,
          look: existing(diagramId),
          decide: (shown, { now, projection }) =>
            Result.map(decideRecordBoardAction(projection, shown, { session, revision, picked }), (events) => ({
              events,
              answer: {
                eventId,
                diagramId,
                revision,
                picked: events.flatMap((e) => (e._tag === "BoardActionRecorded" ? e.picked : [])),
                recordedAt: now
              }
            })),
          keep: () => Effect.void
        }),
        ({ answer }) => answer
      )
    },
    get: rows.get,
    listForCourse: rows.listForCourse
  }
}

const rowsInMemory = Effect.gen(function* () {
  const tx = yield* LearnerTx
  const kept = yield* Ref.make<ReadonlyMap<DiagramId, StoredDiagram>>(new Map())
  // One write at a time: what a write decides on is the row it read.
  const lock = yield* Semaphore.make(1)
  const inCourse = (courseId: CourseId) =>
    Effect.map(Ref.get(kept), (all) => Arr.filter([...all.values()], (diagram) => diagram.courseId === courseId))
  const rows: DiagramRows = {
    write: ({ decide, input, keep, look, operation, output, value }) =>
      Effect.gen(function* () {
        const seen = yield* look
        const answer = yield* tx.write({
          eventId: value.eventId,
          operation,
          input: yield* Effect.orDie(Schema.encodeEffect(Schema.toCodecJson(input))(value)),
          output: Schema.toCodecJson(output),
          decide: (before) =>
            Result.map(decide(seen, before), (decided) => ({
              change: LearnerChange.Append({ events: decided.events }),
              reply: () => decided.answer
            }))
        })
        yield* keep(answer)
        return { answer, replayed: false }
      }).pipe((write) => lock.withPermit(write)),
    get: (diagramId) => Effect.map(Ref.get(kept), (all) => Option.fromUndefinedOr(all.get(diagramId))),
    // Newest first, then by id, so a listing is stable.
    listForCourse: (courseId, skillId) =>
      Effect.map(inCourse(courseId), (diagrams) =>
        diagrams
          .filter((diagram) => skillId === undefined || diagram.skillId === skillId)
          .toSorted(Order.flip(Order.Struct({ updatedAt: DateTime.Order, diagramId: Order.String })))
      ),
    countIn: (courseId) => Effect.map(inCourse(courseId), ({ length }) => length),
    // A retry answers with the revision it first stored, which a later patch may have passed.
    save: (diagram) =>
      Effect.as(
        Ref.update(kept, (all) =>
          (all.get(diagram.diagramId)?.revision ?? 0) >= diagram.revision
            ? all
            : new Map(all).set(diagram.diagramId, diagram)
        ),
        true
      )
  }
  return rows
})
