import { Context, Duration, Effect, Layer } from "effect"
import { eq, lt } from "drizzle-orm"
import { RateLimited } from "@tutor/domain"
import { type DbError, LearnerDb } from "../db/client.ts"
import { rateBuckets } from "../db/schema.ts"
import { nowMs } from "../db/time.ts"
import type { Limit } from "../limits.ts"

/**
 * A generic cell rate algorithm limiter: each key keeps one number, the theoretical arrival time (TAT) of the next
 * call. A call is allowed while `now >= TAT - tolerance`, and moves TAT on by one emission interval. It runs inside
 * the write's transaction, so a write that fails for any other reason doesn't spend the caller's allowance.
 */
export class RateGate extends Context.Service<
  RateGate,
  {
    readonly take: (key: string, limit: Limit) => Effect.Effect<void, DbError | RateLimited>
    /** Deletes the buckets that have filled up again: a missing one allows just as much. */
    readonly prune: Effect.Effect<void, DbError>
  }
>()("@tutor/learner-store/repos/rateGate") {
  static readonly layer = Layer.effect(
    RateGate,
    Effect.gen(function* () {
      const { db } = yield* LearnerDb

      const take = Effect.fn("RateGate.take")(function* (key: string, limit: Limit) {
        const now = yield* nowMs
        const interval = Duration.toMillis(limit.period) / limit.count
        const tolerance = interval * (limit.burst - 1)
        const rows = yield* db
          .select({ tat: rateBuckets.tat })
          .from(rateBuckets)
          .where(eq(rateBuckets.key, key))
          .limit(1)
        const tat = Math.max(rows[0]?.tat ?? now, now)
        const allowAt = tat - tolerance
        if (now < allowAt) {
          return yield* new RateLimited({ retryInSeconds: Math.max(1, Math.ceil((allowAt - now) / 1000)) })
        }
        const next = Math.round(tat + interval)
        yield* db
          .insert(rateBuckets)
          .values({ key, tat: next })
          .onConflictDoUpdate({ target: rateBuckets.key, set: { tat: next } })
      })

      const prune = Effect.flatMap(nowMs, (now) =>
        Effect.asVoid(db.delete(rateBuckets).where(lt(rateBuckets.tat, now)))
      ).pipe(Effect.withSpan("RateGate.prune"))

      return RateGate.of({ take, prune })
    })
  )
}
