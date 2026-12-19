import { Context, DateTime, Effect, Layer, Schema } from "effect"
import { and, asc, eq, gt, or } from "drizzle-orm"
import { TranscriptTurn } from "@tutor/core"
import { type DbError, LearnerDb } from "../db/client.ts"
import { transcriptTurns } from "../db/schema.ts"
import { utc } from "../db/time.ts"

export interface AppendTurnsResult {
  readonly inserted: number
  /** Turns already stored under the same (externalSessionId, turnId): a retried upload. */
  readonly duplicates: number
}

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
  }
>()("@tutor/learner-store/repos/transcripts/TranscriptRepo") {
  static readonly layer = Layer.effect(
    TranscriptRepo,
    Effect.gen(function* () {
      const { db } = yield* LearnerDb

      const appendTurns = Effect.fn("TranscriptRepo.appendTurns")(function* (turns: ReadonlyArray<TranscriptTurn>) {
        if (turns.length === 0) return { inserted: 0, duplicates: 0 }
        const rows = yield* db
          .insert(transcriptTurns)
          .values(
            turns.map((t) => ({
              turnId: t.turnId,
              externalSessionId: t.externalSessionId,
              courseId: t.courseId,
              sessionId: t.sessionId,
              role: t.role,
              text: t.text,
              source: t.source,
              occurredAt: DateTime.toEpochMillis(t.occurredAt)
            }))
          )
          .onConflictDoNothing()
          .returning({ turnId: transcriptTurns.turnId })
        return { inserted: rows.length, duplicates: turns.length - rows.length }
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

      return TranscriptRepo.of({ appendTurns, listTurns })
    })
  )
}
