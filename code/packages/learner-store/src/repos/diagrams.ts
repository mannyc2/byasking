import { Array as Arr, Context, DateTime, Effect, Layer, Schema } from "effect"
import { and, desc, eq } from "drizzle-orm"
import { CourseId, DiagramId, SkillId } from "@tutor/domain"
import { DiagramBody } from "@tutor/diagram/types"
import type { Principal } from "@tutor/core"
import { type DiagramRows, DiagramStore, type StoredDiagram } from "@tutor/core/ports/DiagramStore"
import { LearnerDb } from "../db/client.ts"
import { diagrams } from "../db/schema.ts"
import { utc } from "../db/time.ts"
import { LiveHub } from "../live.ts"
import { LearnerTx, refusing } from "../tx.ts"
import { SessionRepo } from "./sessions.ts"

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

/**
 * The learner's diagrams in the `diagrams` table, beside the journal. Each write runs inside `LearnerTx.write`: one
 * transaction decides on the projection, renews the session, writes the row and appends the event, idempotently by
 * `eventId`. Once a show or a patch commits, the live sockets hear `DiagramChanged`.
 */
export class DiagramsRepo extends Context.Service<
  DiagramsRepo,
  {
    /** The diagrams as one caller has them. */
    readonly storeFor: (principal: Principal) => DiagramStore["Service"]
    readonly get: DiagramRows["get"]
    readonly listForCourse: DiagramRows["listForCourse"]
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

      const allStored = <E>(rows: Effect.Effect<ReadonlyArray<typeof diagrams.$inferSelect>, E>) =>
        Effect.orDie(Effect.flatMap(rows, Effect.forEach(toStored, { concurrency: 1 })))

      const get: DiagramRows["get"] = (diagramId) =>
        Effect.map(allStored(db.select().from(diagrams).where(eq(diagrams.diagramId, diagramId)).limit(1)), Arr.head)

      const listForCourse: DiagramRows["listForCourse"] = (courseId, skillId) =>
        allStored(
          db
            .select()
            .from(diagrams)
            .where(
              and(eq(diagrams.courseId, courseId), skillId === undefined ? undefined : eq(diagrams.skillId, skillId))
            )
            .orderBy(desc(diagrams.updatedAt), desc(diagrams.diagramId))
        )

      const rowsFor = (principal: Principal): DiagramRows => ({
        write: ({ decide, input, keep, look, operation, output, value }) =>
          Effect.gen(function* () {
            const args = yield* Effect.orDie(Schema.encodeEffect(Schema.toCodecJson(input))(value))
            const written = yield* tx
              .write({ principal, key: value.eventId, tool: operation, args, output }, (before) =>
                Effect.gen(function* () {
                  const { answer, events } = yield* Effect.fromResult(decide(yield* look, before))
                  yield* sessions.touch(value.sessionId)
                  yield* keep(answer)
                  return { events, respond: () => answer }
                })
              )
              .pipe(refusing)
            return { answer: written.output, replayed: written.replayed }
          }),
        get,
        listForCourse,
        countIn: (courseId) => Effect.orDie(db.$count(diagrams, eq(diagrams.courseId, courseId))),
        save: ({ body, courseId, diagramId, revision, skillId, updatedAt }) =>
          Effect.gen(function* () {
            const row = { revision, body: yield* encodeBody(body), updatedAt: DateTime.toEpochMillis(updatedAt) }
            if (revision === 1) {
              yield* db.insert(diagrams).values({ diagramId, courseId, skillId, ...row })
              return true
            }
            const moved = yield* db
              .update(diagrams)
              .set(row)
              .where(and(eq(diagrams.diagramId, diagramId), eq(diagrams.revision, revision - 1)))
              .returning({ diagramId: diagrams.diagramId })
            return moved.length > 0
          }).pipe(Effect.orDie)
      })

      const storeFor = (principal: Principal) => {
        const store = DiagramStore.over(rowsFor(principal), ({ courseId, diagramId, revision }) =>
          live.publish([{ _tag: "DiagramChanged", diagramId, courseId, revision }])
        )
        return DiagramStore.of({
          ...store,
          show: (input) => Effect.withSpan(store.show(input), "DiagramsRepo.show"),
          patch: (input) => Effect.withSpan(store.patch(input), "DiagramsRepo.patch"),
          recordAction: (input) => Effect.withSpan(store.recordAction(input), "DiagramsRepo.recordAction")
        })
      }

      return DiagramsRepo.of({
        storeFor,
        get,
        listForCourse,
        listAll: allStored(db.select().from(diagrams).orderBy(diagrams.updatedAt, diagrams.diagramId))
      })
    })
  )
}
