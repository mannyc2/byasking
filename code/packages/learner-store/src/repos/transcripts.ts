import { Context, DateTime, Effect, Layer, Schema } from "effect"
import { and, asc, count, eq, gt, or, sql } from "drizzle-orm"
import type { CourseId } from "@tutor/domain"
import { TranscriptTurn } from "@tutor/core"
import { type DbError, LearnerDb } from "../db/client.ts"
import { transcriptTurns } from "../db/schema.ts"
import { insertsOf } from "../db/statements.ts"
import { utc } from "../db/time.ts"

export interface AppendTurnsResult {
  readonly inserted: number
  /** Turns already stored under the same (externalSessionId, turnId): a retried upload. */
  readonly duplicates: number
  /** UTF-8 bytes of the inserted turns' text. */
  readonly bytes: number
}

const textBytes = sql<number>`length(CAST(${transcriptTurns.text} AS BLOB))`.mapWith(Number)

const decodeTurn = Schema.decodeUnknownSync(TranscriptTurn)

/** Raw transcript turns an agent uploads, kept per external session for grading and import. */
export class TranscriptRepo extends Context.Service<
  TranscriptRepo,
  {
    /** Idempotent on (externalSessionId, turnId): a retried batch stores each turn once. */
    readonly appendTurns: (turns: ReadonlyArray<TranscriptTurn>) => Effect.Effect<AppendTurnsResult, DbError>
    /** One external session's turns in time order, optionally after a turn already read. */
    readonly listTurns: (input: {
      readonly externalSessionId: string
      readonly limit: number
      readonly after?: { readonly occurredAt: DateTime.Utc; readonly turnId: string }
    }) => Effect.Effect<ReadonlyArray<TranscriptTurn>, DbError>
    /**
     * Deletes the turns about a course: the ones sent with its id, and the ones sent with a session of it. Returns what
     * went. Runs before the course's sessions are deleted.
     */
    readonly forgetCourse: (
      courseId: CourseId
    ) => Effect.Effect<{ readonly turns: number; readonly bytes: number }, DbError>
  }
>()("@tutor/learner-store/repos/transcripts/TranscriptRepo") {
  static readonly layer = Layer.effect(
    TranscriptRepo,
    Effect.gen(function* () {
      const { db } = yield* LearnerDb

      const appendTurns = Effect.fn("TranscriptRepo.appendTurns")(function* (turns: ReadonlyArray<TranscriptTurn>) {
        const rows = turns.map((t) => ({ ...t, occurredAt: DateTime.toEpochMillis(t.occurredAt) }))
        const stored = yield* Effect.forEach(
          insertsOf(transcriptTurns, rows),
          (some) => db.insert(transcriptTurns).values(some).onConflictDoNothing().returning({ bytes: textBytes }),
          { concurrency: 1 }
        )
        const inserted = stored.flat()
        return {
          inserted: inserted.length,
          duplicates: turns.length - inserted.length,
          bytes: inserted.reduce((n, r) => n + r.bytes, 0)
        }
      })

      const listTurns = Effect.fn("TranscriptRepo.listTurns")(function* (input: {
        readonly externalSessionId: string
        readonly limit: number
        readonly after?: { readonly occurredAt: DateTime.Utc; readonly turnId: string }
      }) {
        const session = eq(transcriptTurns.externalSessionId, input.externalSessionId)
        const after = input.after
        const at = after === undefined ? 0 : DateTime.toEpochMillis(after.occurredAt)
        const rows = yield* db
          .select()
          .from(transcriptTurns)
          .where(
            after === undefined
              ? session
              : and(
                  session,
                  or(
                    gt(transcriptTurns.occurredAt, at),
                    and(eq(transcriptTurns.occurredAt, at), gt(transcriptTurns.turnId, after.turnId))
                  )
                )
          )
          .orderBy(asc(transcriptTurns.occurredAt), asc(transcriptTurns.turnId))
          .limit(input.limit)
        return rows.map((r) => decodeTurn({ ...r, occurredAt: DateTime.formatIso(utc(r.occurredAt)) }))
      })

      const forgetCourse = Effect.fn("TranscriptRepo.forgetCourse")(function* (courseId: CourseId) {
        const about = or(
          eq(transcriptTurns.courseId, courseId),
          sql`${transcriptTurns.sessionId} IN (SELECT session_id FROM sessions WHERE course_id = ${courseId})`
        )
        const found = yield* db
          .select({ turns: count(), bytes: sql<number>`coalesce(sum(${textBytes}), 0)`.mapWith(Number) })
          .from(transcriptTurns)
          .where(about)
        yield* db.delete(transcriptTurns).where(about)
        return found[0] ?? { turns: 0, bytes: 0 }
      })

      return TranscriptRepo.of({ appendTurns, listTurns, forgetCourse })
    })
  )
}
