import { Array as Arr, Context, DateTime, Effect, Layer, Schema } from "effect"
import { and, desc, eq } from "drizzle-orm"
import { CourseId, DiagramId, SkillId, type TutorEvent } from "@tutor/domain"
import { decidePatchDiagram, decideRecordBoardAction, decideShowDiagram } from "@tutor/domain/deciders/diagram"
import { diagramIdFor, StaleDiagramRevision, UnknownDiagram } from "@tutor/domain/diagram"
import { DiagramBody } from "@tutor/diagram/types"
import { LearnerChange, type Principal } from "@tutor/core"
import {
  type DiagramStore,
  PatchDiagramInput,
  RecordActionInput,
  RecordedAction,
  ShowDiagramInput,
  StoredDiagram
} from "@tutor/core/ports/DiagramStore"
import { LearnerDb } from "../db/client.ts"
import { diagrams } from "../db/schema.ts"
import { utc } from "../db/time.ts"
import { LiveHub } from "../live.ts"
import { LearnerTx, type WriteResult } from "../tx.ts"

const encodeBody = Schema.encodeEffect(DiagramBody)
const decodeBody = Schema.decodeUnknownEffect(DiagramBody)

/** A row as the store's diagram: its body decoded, so one written under other rules fails loudly here. */
const toStored = (row: typeof diagrams.$inferSelect) =>
  Effect.map(Effect.orDie(decodeBody(row.body)), (body): StoredDiagram => ({
    diagramId: DiagramId.make(row.diagramId),
    courseId: CourseId.make(row.courseId),
    skillId: SkillId.make(row.skillId),
    revision: row.revision,
    updatedAt: utc(row.updatedAt),
    body
  }))

/** What a revision puts in its diagram's row. */
const revised = ({ body, revision, updatedAt }: StoredDiagram) =>
  Effect.map(Effect.orDie(encodeBody(body)), (encoded) => ({
    revision,
    body: encoded,
    updatedAt: DateTime.toEpochMillis(updatedAt)
  }))

/** A decision that appends `events` and answers with what it kept. */
const appending = <A>(events: ReadonlyArray<TutorEvent>, answer: A) => ({
  change: LearnerChange.Append({ events }),
  reply: () => answer
})

/**
 * The learner's diagrams in the `diagrams` table, beside the journal. Each write runs inside `LearnerTx.write`: one
 * transaction decides on the projection, writes the row and appends the event, which renews the session, idempotently by
 * `eventId`. Once a show or a patch commits, the live sockets hear `DiagramChanged`.
 */
export class DiagramsRepo extends Context.Service<
  DiagramsRepo,
  {
    /** One caller's writes, with what follows each once it's in. */
    readonly writesFor: (
      principal: Principal,
      after: Effect.Effect<void>
    ) => Pick<DiagramStore["Service"], "showDiagram" | "patchDiagram" | "recordBoardAction">
    readonly reads: Pick<DiagramStore["Service"], "getDiagram" | "listDiagrams">
  }
>()("@tutor/learner-store/repos/diagrams/DiagramsRepo") {
  static readonly layer = Layer.effect(
    DiagramsRepo,
    Effect.gen(function* () {
      const { db } = yield* LearnerDb
      const tx = yield* LearnerTx
      const live = yield* LiveHub

      const allStored = <E>(rows: Effect.Effect<ReadonlyArray<typeof diagrams.$inferSelect>, E>) =>
        Effect.orDie(Effect.flatMap(rows, Effect.forEach(toStored, { concurrency: 1 })))

      const get = (diagramId: DiagramId) =>
        Effect.map(allStored(db.select().from(diagrams).where(eq(diagrams.diagramId, diagramId)).limit(1)), Arr.head)

      const listForCourse = (courseId: CourseId, skillId?: SkillId) =>
        allStored(
          db
            .select()
            .from(diagrams)
            .where(
              and(eq(diagrams.courseId, courseId), skillId === undefined ? undefined : eq(diagrams.skillId, skillId))
            )
            .orderBy(desc(diagrams.updatedAt), desc(diagrams.diagramId))
        )

      const existing = (diagramId: DiagramId) =>
        Effect.flatMap(
          get(diagramId),
          Effect.fromOption(() => new UnknownDiagram({ diagramId }))
        )

      /** A revision, once the live sockets have heard of it. A retry tells nobody again. */
      const announced = <E>(write: Effect.Effect<WriteResult<StoredDiagram>, E>) =>
        Effect.gen(function* () {
          const { output, replayed } = yield* write
          const { courseId, diagramId, revision } = output
          if (!replayed) yield* live.publish([{ _tag: "DiagramChanged", diagramId, courseId, revision }])
          return output
        })

      const show = Effect.fn("DiagramsRepo.show")(function* (principal: Principal, value: ShowDiagramInput) {
        const { body, courseId, eventId, sessionId: session, skillId } = value
        const diagramId = diagramIdFor(eventId)
        const request = { operation: "show_diagram", input: ShowDiagramInput, output: StoredDiagram }
        const written = tx.write(
          { ...request, principal, value },
          Effect.fnUntraced(function* ({ now, projection }) {
            const shownInCourse = yield* db.$count(diagrams, eq(diagrams.courseId, courseId))
            const command = { diagramId, session, courseId, skillId, shownInCourse }
            const events = yield* Effect.fromResult(decideShowDiagram(projection, command))
            const shown: StoredDiagram = { diagramId, courseId, skillId, revision: 1, updatedAt: now, body }
            yield* db.insert(diagrams).values({ diagramId, courseId, skillId, ...(yield* revised(shown)) })
            return appending(events, shown)
          })
        )
        return yield* announced(written)
      })

      const patch = Effect.fn("DiagramsRepo.patch")(function* (principal: Principal, value: PatchDiagramInput) {
        const { body, diagramId, expectedRevision, sessionId: session } = value
        const request = { operation: "patch_diagram", input: PatchDiagramInput, output: StoredDiagram }
        const written = tx.write(
          { ...request, principal, value },
          Effect.fnUntraced(function* ({ now, projection }) {
            const before = yield* existing(diagramId)
            const events = yield* Effect.fromResult(
              decidePatchDiagram(projection, before, { session, expectedRevision })
            )
            const next: StoredDiagram = { ...before, revision: before.revision + 1, updatedAt: now, body }
            const moved = yield* db
              .update(diagrams)
              .set(yield* revised(next))
              .where(and(eq(diagrams.diagramId, diagramId), eq(diagrams.revision, before.revision)))
              .returning({ diagramId: diagrams.diagramId })
            // The revision it was made against is the guard: a patch that raced this one has moved it on.
            if (moved.length === 0) {
              const { revision: current } = before
              return yield* new StaleDiagramRevision({ diagramId, expected: expectedRevision, current })
            }
            return appending(events, next)
          })
        )
        return yield* announced(written)
      })

      const recordAction = Effect.fn("DiagramsRepo.recordAction")(function* (
        principal: Principal,
        value: RecordActionInput
      ) {
        const { diagramId, eventId, picked, revision, sessionId: session } = value
        const request = { operation: "record_board_action", input: RecordActionInput, output: RecordedAction }
        const { output } = yield* tx.write(
          { ...request, principal, value },
          Effect.fnUntraced(function* ({ now, projection }) {
            const shown = yield* existing(diagramId)
            const events = yield* Effect.fromResult(
              decideRecordBoardAction(projection, shown, { session, revision, picked })
            )
            const kept = events.flatMap((e) => (e._tag === "BoardActionRecorded" ? e.picked : []))
            return appending(events, { eventId, diagramId, revision, picked: kept, recordedAt: now })
          })
        )
        return output
      })

      return DiagramsRepo.of({
        writesFor: (principal, after) => ({
          showDiagram: (input) => Effect.tap(show(principal, input), () => after),
          patchDiagram: (input) => Effect.tap(patch(principal, input), () => after),
          recordBoardAction: (input) => Effect.tap(recordAction(principal, input), () => after)
        }),
        reads: {
          getDiagram: ({ diagramId }) => get(diagramId),
          listDiagrams: ({ courseId, skillId }) => listForCourse(courseId, skillId)
        }
      })
    })
  )
}
