import { Context, DateTime, Effect, Layer, Option, Result, Schema } from "effect"
import { and, desc, eq, sql } from "drizzle-orm"
import {
  CourseId,
  DiagramId,
  IdempotencyConflict,
  QuotaExceeded,
  RateLimited,
  SkillId,
  type TutorEvent,
  WriteRefused
} from "@tutor/domain"
import { decidePatchDiagram, decideRecordBoardAction, decideShowDiagram } from "@tutor/domain/deciders/diagram"
import { diagramIdFor, StaleDiagramRevision, UnknownDiagram } from "@tutor/domain/diagram"
import { DiagramBody } from "@tutor/diagram/types"
import { CurrentPrincipal, type Principal } from "@tutor/core"
import {
  type ActionRefusal,
  type PatchDiagramInput,
  PatchDiagramInput as PatchInput,
  type PatchRefusal,
  RecordActionInput,
  RecordedAction,
  refusingQuota,
  type ShowDiagramInput,
  ShowDiagramInput as ShowInput,
  type ShowRefusal,
  DiagramStore,
  StoredDiagram
} from "@tutor/core/ports/DiagramStore"
import { dieOnDbError, LearnerDb } from "../db/client.ts"
import { diagrams } from "../db/schema.ts"
import { utc } from "../db/time.ts"
import { LiveHub } from "../live.ts"
import { LearnerTx, type WriteContext } from "../tx.ts"
import { SessionRepo } from "./sessions.ts"

const encodeBody = (body: DiagramBody) => Effect.orDie(Schema.encodeEffect(DiagramBody)(body))
const decodeBody = (body: unknown) => Effect.orDie(Schema.decodeUnknownEffect(DiagramBody)(body))
const encodeArgs = <S extends Schema.Top & { readonly DecodingServices: never; readonly EncodingServices: never }>(
  schema: S,
  value: S["Type"]
) => Effect.orDie(Schema.encodeEffect(Schema.toCodecJson(schema))(value))

/** A row as the store's diagram: its body decoded, so one written under other rules fails loudly here. */
const toStored = (row: typeof diagrams.$inferSelect) =>
  Effect.map(decodeBody(row.body), (body): StoredDiagram => ({
    diagramId: DiagramId.make(row.diagramId),
    courseId: CourseId.make(row.courseId),
    skillId: SkillId.make(row.skillId),
    revision: row.revision,
    updatedAt: utc(row.updatedAt),
    body
  }))

/** A refusal the write boundary makes, as the domain names it. */
const refusing = <E>(error: E | IdempotencyConflict | RateLimited | QuotaExceeded): E | WriteRefused =>
  error instanceof IdempotencyConflict || error instanceof RateLimited || error instanceof QuotaExceeded
    ? new WriteRefused({ reason: error })
    : error

const decided = <E>(result: Result.Result<ReadonlyArray<TutorEvent>, E | QuotaExceeded>) =>
  Effect.fromResult(Result.mapError(result, refusingQuota))

/**
 * The learner's diagrams in the `diagrams` table, beside the journal. Each write runs inside `LearnerTx.write`: one
 * transaction decides on the projection, renews the session, writes the row and appends the event, idempotently by
 * `eventId`. A patch lands only on the revision it was made against. Once a show or a patch commits, the live sockets
 * hear `DiagramChanged`; a replayed retry tells nobody again.
 */
export class DiagramsRepo extends Context.Service<
  DiagramsRepo,
  {
    readonly show: (principal: Principal, input: ShowDiagramInput) => Effect.Effect<StoredDiagram, ShowRefusal>
    readonly patch: (principal: Principal, input: PatchDiagramInput) => Effect.Effect<StoredDiagram, PatchRefusal>
    readonly recordAction: (
      principal: Principal,
      input: RecordActionInput
    ) => Effect.Effect<RecordedAction, ActionRefusal>
    readonly get: (diagramId: DiagramId) => Effect.Effect<Option.Option<StoredDiagram>>
    /** A course's diagrams, newest first, or one skill's. */
    readonly listForCourse: (courseId: CourseId, skillId?: SkillId) => Effect.Effect<ReadonlyArray<StoredDiagram>>
    /** Every diagram the learner has, oldest first, for their export. */
    readonly listAll: Effect.Effect<ReadonlyArray<StoredDiagram>>
  }
>()("@tutor/learner-store/repos/diagrams/DiagramsRepo") {
  static readonly layer = Layer.effect(
    DiagramsRepo,
    Effect.gen(function* () {
      const { db } = yield* LearnerDb
      const tx = yield* LearnerTx
      const sessions = yield* SessionRepo
      const live = yield* LiveHub

      const find = (diagramId: DiagramId) =>
        db
          .select()
          .from(diagrams)
          .where(eq(diagrams.diagramId, diagramId))
          .limit(1)
          .pipe(Effect.flatMap((rows) => Effect.forEach(rows, toStored)))

      const existing = (diagramId: DiagramId) =>
        Effect.flatMap(find(diagramId), ([row]) =>
          row === undefined ? Effect.fail(new UnknownDiagram({ diagramId })) : Effect.succeed(row)
        )

      const announce = ({ courseId, diagramId, revision }: StoredDiagram) =>
        live.publish([{ _tag: "DiagramChanged", diagramId, courseId, revision }])

      const show = Effect.fn("DiagramsRepo.show")(function* (principal: Principal, input: ShowDiagramInput) {
        const diagramId = diagramIdFor(input.eventId)
        const { body, courseId, sessionId, skillId } = input
        const row = yield* encodeBody(body)
        const request = { principal, key: input.eventId, tool: "show_diagram", output: StoredDiagram }
        const result = yield* tx
          .write({ ...request, args: yield* encodeArgs(ShowInput, input) }, ({ now, projection }) =>
            Effect.gen(function* () {
              const [shown] = yield* db
                .select({ n: sql<number>`count(*)` })
                .from(diagrams)
                .where(eq(diagrams.courseId, courseId))
              const events = yield* decided(
                decideShowDiagram(projection, {
                  diagramId,
                  session: sessionId,
                  courseId,
                  skillId,
                  shownInCourse: shown?.n ?? 0
                })
              )
              yield* sessions.touch(sessionId)
              const updatedAt = DateTime.toEpochMillis(now)
              yield* db.insert(diagrams).values({ diagramId, courseId, skillId, revision: 1, body: row, updatedAt })
              const stored: StoredDiagram = { diagramId, courseId, skillId, revision: 1, updatedAt: now, body }
              return { events, respond: () => stored }
            })
          )
          .pipe(Effect.mapError(refusing), dieOnDbError)
        if (!result.replayed) yield* announce(result.output)
        return result.output
      })

      const patch = Effect.fn("DiagramsRepo.patch")(function* (principal: Principal, input: PatchDiagramInput) {
        const { body, diagramId, expectedRevision, sessionId } = input
        const row = yield* encodeBody(body)
        const request = { principal, key: input.eventId, tool: "patch_diagram", output: StoredDiagram }
        const result = yield* tx
          .write({ ...request, args: yield* encodeArgs(PatchInput, input) }, ({ now, projection }: WriteContext) =>
            Effect.gen(function* () {
              const before = yield* existing(diagramId)
              const events = yield* decided(
                decidePatchDiagram(projection, before, { session: sessionId, expectedRevision })
              )
              yield* sessions.touch(sessionId)
              const revision = before.revision + 1
              const updatedAt = DateTime.toEpochMillis(now)
              // The revision it was made against is the guard: a patch that raced this one has moved it on.
              const moved = yield* db
                .update(diagrams)
                .set({ revision, body: row, updatedAt })
                .where(and(eq(diagrams.diagramId, diagramId), eq(diagrams.revision, expectedRevision)))
                .returning({ diagramId: diagrams.diagramId })
              if (moved.length === 0) {
                return yield* new StaleDiagramRevision({
                  diagramId,
                  expected: expectedRevision,
                  current: before.revision
                })
              }
              const stored: StoredDiagram = { ...before, revision, updatedAt: now, body }
              return { events, respond: () => stored }
            })
          )
          .pipe(Effect.mapError(refusing), dieOnDbError)
        if (!result.replayed) yield* announce(result.output)
        return result.output
      })

      const recordAction = Effect.fn("DiagramsRepo.recordAction")(function* (
        principal: Principal,
        input: RecordActionInput
      ) {
        const { diagramId, picked, revision, sessionId } = input
        const request = { principal, key: input.eventId, tool: "record_board_action", output: RecordedAction }
        const result = yield* tx
          .write({ ...request, args: yield* encodeArgs(RecordActionInput, input) }, ({ now, projection }) =>
            Effect.gen(function* () {
              const shown = yield* existing(diagramId)
              const events = yield* decided(
                decideRecordBoardAction(projection, shown, { session: sessionId, revision, picked })
              )
              yield* sessions.touch(sessionId)
              const kept = events.flatMap((e) => (e._tag === "BoardActionRecorded" ? e.picked : []))
              const recorded: RecordedAction = {
                eventId: input.eventId,
                diagramId,
                revision,
                picked: kept,
                recordedAt: now
              }
              return { events, respond: () => recorded }
            })
          )
          .pipe(Effect.mapError(refusing), dieOnDbError)
        return result.output
      })

      const get = (diagramId: DiagramId) =>
        find(diagramId).pipe(
          Effect.map((rows) => Option.fromUndefinedOr(rows[0])),
          Effect.orDie
        )

      const listForCourse = (courseId: CourseId, skillId?: SkillId) =>
        db
          .select()
          .from(diagrams)
          .where(
            skillId === undefined
              ? eq(diagrams.courseId, courseId)
              : and(eq(diagrams.courseId, courseId), eq(diagrams.skillId, skillId))
          )
          .orderBy(desc(diagrams.updatedAt), desc(diagrams.diagramId))
          .pipe(
            Effect.flatMap((rows) => Effect.forEach(rows, toStored)),
            Effect.orDie
          )

      const listAll = db
        .select()
        .from(diagrams)
        .orderBy(diagrams.updatedAt, diagrams.diagramId)
        .pipe(
          Effect.flatMap((rows) => Effect.forEach(rows, toStored)),
          Effect.orDie
        )

      return DiagramsRepo.of({ show, patch, recordAction, get, listForCourse, listAll })
    })
  )

  /** The caller's `DiagramStore`, over this learner's repo. */
  static readonly asDiagramStore = Layer.effect(
    DiagramStore,
    Effect.gen(function* () {
      return diagramStoreFor(yield* DiagramsRepo, yield* CurrentPrincipal)
    })
  )
}

/** The repo bound to one caller, as the `DiagramStore` port has it. */
export const diagramStoreFor = (repo: DiagramsRepo["Service"], principal: Principal): DiagramStore["Service"] =>
  DiagramStore.of({
    show: (input) => repo.show(principal, input),
    patch: (input) => repo.patch(principal, input),
    recordAction: (input) => repo.recordAction(principal, input),
    get: repo.get,
    listForCourse: repo.listForCourse
  })
