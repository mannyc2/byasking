import { Context, Duration, Effect, Equal, Layer, Option, Schema } from "effect"
import { Digest } from "effect/crypto"
import { eq, lt } from "drizzle-orm"
import { IdempotencyConflict } from "@tutor/domain"
import { type DbError, LearnerDb } from "../db/client.ts"
import { idempotency } from "../db/schema.ts"
import { nowMs } from "../db/time.ts"

/** How long a write's result is kept for its retries. */
export const IDEMPOTENCY_WINDOW = Duration.hours(24)

/** JSON with every object's keys sorted, so the same arguments always hash the same. */
export const canonicalJson = (value: unknown): string =>
  JSON.stringify(value, (_key, v: unknown) =>
    v !== null && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
      : v
  )

const utf8 = new TextEncoder()
const StoredResult = Schema.fromJsonString(Schema.Unknown)
const encodeResult = Schema.encodeSync(StoredResult)
const decodeResult = Schema.decodeSync(StoredResult)

/**
 * Write idempotency by event id. A retry with the same tool and arguments gets the first result back; the same key
 * with different arguments is an {@link IdempotencyConflict}. Rows older than {@link IDEMPOTENCY_WINDOW} are pruned.
 */
export class IdempotencyRepo extends Context.Service<
  IdempotencyRepo,
  {
    /** SHA-256 over the tool name and its canonical encoded arguments. */
    readonly argsHash: (tool: string, args: unknown) => Effect.Effect<string>
    /** The stored, encoded result of an earlier identical write; none for a new key. */
    readonly lookup: (input: {
      readonly key: string
      readonly tool: string
      readonly argsHash: string
    }) => Effect.Effect<Option.Option<unknown>, DbError | IdempotencyConflict>
    readonly save: (input: {
      readonly key: string
      readonly tool: string
      readonly argsHash: string
      readonly result: unknown
    }) => Effect.Effect<void, DbError>
    readonly prune: Effect.Effect<number, DbError>
  }
>()("@tutor/learner-store/repos/idempotency/IdempotencyRepo") {
  static readonly layer = Layer.effect(
    IdempotencyRepo,
    Effect.gen(function* () {
      const { db } = yield* LearnerDb
      const digest = yield* Digest.Digest

      const argsHash = (tool: string, args: unknown) =>
        digest.digestHex(Digest.sha256, utf8.encode(`${tool}\n${canonicalJson(args)}`))

      const lookup = Effect.fn("IdempotencyRepo.lookup")(function* (input: {
        readonly key: string
        readonly tool: string
        readonly argsHash: string
      }) {
        const rows = yield* db.select().from(idempotency).where(eq(idempotency.key, input.key)).limit(1)
        const seen = rows[0]
        if (seen === undefined || seen.createdAt < (yield* nowMs) - Duration.toMillis(IDEMPOTENCY_WINDOW)) {
          return Option.none()
        }
        if (!Equal.equals(seen.tool, input.tool) || !Equal.equals(seen.argsHash, input.argsHash)) {
          return yield* new IdempotencyConflict({ key: input.key })
        }
        return Option.some(decodeResult(seen.result))
      })

      const save = Effect.fn("IdempotencyRepo.save")(function* (input: {
        readonly key: string
        readonly tool: string
        readonly argsHash: string
        readonly result: unknown
      }) {
        const row = {
          tool: input.tool,
          argsHash: input.argsHash,
          result: encodeResult(input.result),
          createdAt: yield* nowMs
        }
        yield* db
          .insert(idempotency)
          .values({ key: input.key, ...row })
          .onConflictDoUpdate({ target: idempotency.key, set: row })
      })

      const prune = Effect.gen(function* () {
        const cutoff = (yield* nowMs) - Duration.toMillis(IDEMPOTENCY_WINDOW)
        const gone = yield* db
          .delete(idempotency)
          .where(lt(idempotency.createdAt, cutoff))
          .returning({ key: idempotency.key })
        return gone.length
      }).pipe(Effect.withSpan("IdempotencyRepo.prune"))

      return IdempotencyRepo.of({ argsHash, lookup, save, prune })
    })
  )
}
