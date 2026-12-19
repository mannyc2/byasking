import { Context, type DateTime, Duration, Effect, Layer, Option, Schema } from "effect"
import { Digest, SecureRandom } from "effect/crypto"
import { and, desc, eq, isNull } from "drizzle-orm"
import { Agent, TokenId } from "@tutor/domain"
import { Scope } from "@tutor/core"
import { type DbError, LearnerDb } from "../db/client.ts"
import { credentials } from "../db/schema.ts"
import { nowMs, utc, utcOption } from "../db/time.ts"

/** A personal token as the settings page shows it: never the token, never its hash. */
export interface CredentialView {
  readonly tokenId: TokenId
  readonly name: string
  readonly agent: Agent
  readonly prefix: string
  readonly lastFour: string
  readonly scopes: ReadonlyArray<Scope>
  readonly createdAt: DateTime.Utc
  readonly expiresAt: Option.Option<DateTime.Utc>
  readonly lastUsedAt: Option.Option<DateTime.Utc>
}

export interface StoreCredentialInput {
  readonly name: string
  readonly agent: Agent
  readonly scopes: ReadonlyArray<Scope>
  /** How long the token lives; none for no expiry, which the settings page warns about. */
  readonly expiresIn: Option.Option<Duration.Duration>
  /** The hash and display parts of a token the edge minted with its key ring. */
  readonly minted: { readonly hash: string; readonly prefix: string; readonly lastFour: string }
}

/** last_used_at is written at most this often, so authenticating stays a read. */
const TOUCH_EVERY = Duration.hours(1)

const decodeAgent = Schema.decodeUnknownSync(Agent)
const decodeScopes = Schema.decodeUnknownSync(Schema.Array(Scope))
const utf8 = new TextEncoder()

const toView = (r: typeof credentials.$inferSelect): CredentialView => ({
  tokenId: TokenId.make(r.tokenId),
  name: r.name,
  agent: decodeAgent(r.agent),
  prefix: r.prefix,
  lastFour: r.lastFour,
  scopes: decodeScopes(r.scopes),
  createdAt: utc(r.createdAt),
  expiresAt: utcOption(r.expiresAt),
  lastUsedAt: utcOption(r.lastUsedAt)
})

/**
 * The learner's personal tokens. The edge has already checked a token's HMAC; this is the authoritative check, by the
 * SHA-256 of the whole token, on the object's own table: a revoked token stops on the very next call, with no D1 read.
 */
export class CredentialsRepo extends Context.Service<
  CredentialsRepo,
  {
    readonly mint: (input: StoreCredentialInput) => Effect.Effect<CredentialView, DbError>
    /** The credential for a token that is known, unrevoked and unexpired; none for anything else. */
    readonly authenticate: (token: string) => Effect.Effect<Option.Option<CredentialView>, DbError>
    readonly list: Effect.Effect<ReadonlyArray<CredentialView>, DbError>
    /** Whether a live token was revoked. */
    readonly revoke: (tokenId: TokenId) => Effect.Effect<boolean, DbError>
  }
>()("@tutor/learner-store/repos/credentials/CredentialsRepo") {
  static readonly layer = Layer.effect(
    CredentialsRepo,
    Effect.gen(function* () {
      const { db } = yield* LearnerDb
      const digest = yield* Digest.Digest
      const random = yield* SecureRandom.SecureRandom

      const mint = Effect.fn("CredentialsRepo.mint")(function* (input: StoreCredentialInput) {
        const now = yield* nowMs
        const rows = yield* db
          .insert(credentials)
          .values({
            tokenId: `tok_${yield* random.uuidV4()}`,
            name: input.name,
            agent: input.agent,
            hash: input.minted.hash,
            prefix: input.minted.prefix,
            lastFour: input.minted.lastFour,
            scopes: input.scopes,
            createdAt: now,
            expiresAt: Option.getOrNull(Option.map(input.expiresIn, (d) => now + Duration.toMillis(d)))
          })
          .returning()
        const row = rows[0]
        return row === undefined ? yield* Effect.die("Inserting a credential returned no row") : toView(row)
      })

      const authenticate = Effect.fn("CredentialsRepo.authenticate")(function* (token: string) {
        const hash = yield* digest.digestHex(Digest.sha256, utf8.encode(token))
        const rows = yield* db
          .select()
          .from(credentials)
          .where(and(eq(credentials.hash, hash), isNull(credentials.revokedAt)))
          .limit(1)
        const row = rows[0]
        const now = yield* nowMs
        if (row === undefined || (row.expiresAt !== null && row.expiresAt <= now)) return Option.none<CredentialView>()
        if (row.lastUsedAt === null || row.lastUsedAt < now - Duration.toMillis(TOUCH_EVERY)) {
          yield* db.update(credentials).set({ lastUsedAt: now }).where(eq(credentials.tokenId, row.tokenId))
          return Option.some(toView({ ...row, lastUsedAt: now }))
        }
        return Option.some(toView(row))
      })

      const list = db
        .select()
        .from(credentials)
        .where(isNull(credentials.revokedAt))
        .orderBy(desc(credentials.createdAt), desc(credentials.tokenId))
        .pipe(
          Effect.map((rows) => rows.map(toView)),
          Effect.withSpan("CredentialsRepo.list")
        )

      const revoke = Effect.fn("CredentialsRepo.revoke")(function* (tokenId: TokenId) {
        const rows = yield* db
          .update(credentials)
          .set({ revokedAt: yield* nowMs })
          .where(and(eq(credentials.tokenId, tokenId), isNull(credentials.revokedAt)))
          .returning({ tokenId: credentials.tokenId })
        return rows.length > 0
      })

      return CredentialsRepo.of({ mint, authenticate, list, revoke })
    })
  )
}
