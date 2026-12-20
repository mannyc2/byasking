import { Config, Context, DateTime, Effect, Layer, Option, Redacted, Result, Schema } from "effect"
import { Aead, Kdf, SecureRandom } from "effect/crypto"
import { Base64Url } from "effect/encoding"
import { eq } from "drizzle-orm"
import type { LearnerId } from "@tutor/domain"
import { type DbError, LearnerDb } from "../db/client.ts"
import { learnerSecrets } from "../db/schema.ts"
import { nowMs } from "../db/time.ts"

const utf8 = new TextEncoder()
const fromUtf8 = new TextDecoder("utf-8", { fatal: true })

/** Fixed, so the same KEY_ENCRYPTION_KEY always opens what it sealed. Versioned, so a new scheme can sit beside it. */
const KDF_SALT = utf8.encode("@tutor/learner-store/repos/secrets")
const KDF_INFO = utf8.encode("learner-secrets aes-256-gcm v1")
const NONCE_BYTES = 12

/** What a page may know of a stored secret. */
export interface SecretStatus {
  readonly lastFour: string
  readonly updatedAt: DateTime.Utc
}

/** A stored secret that doesn't open: tampered with, moved to another learner, or sealed under another key. */
export class SecretUnreadable extends Schema.TaggedError<SecretUnreadable, { readonly brand: unique symbol }>()(
  "SecretUnreadable",
  { secret: Schema.String }
) {
  override get message() {
    return `The stored secret ${this.secret} can't be opened with this object's key. Store it again.`
  }
}

/**
 * The AES-256-GCM key secrets are sealed under: derived with HKDF-SHA256 from `KEY_ENCRYPTION_KEY`, which lives in the
 * Worker's secrets and never in the learner's database.
 */
export class SecretsKey extends Context.Service<SecretsKey, { readonly key: Aead.Key<Aead.AesGcm> }>()(
  "@tutor/learner-store/repos/secrets/SecretsKey"
) {
  static readonly derive = (secret: Redacted.Redacted<string>) =>
    Effect.gen(function* () {
      const kdf = yield* Kdf.Kdf
      const bytes = yield* kdf.derive(Kdf.hkdfSha256, utf8.encode(Redacted.value(secret)), {
        salt: KDF_SALT,
        info: KDF_INFO,
        length: 32
      })
      return SecretsKey.of({ key: yield* Aead.key(Aead.aes256Gcm, bytes) })
    }).pipe(Effect.orDie)

  static readonly layer = (secret: Redacted.Redacted<string>) =>
    Layer.effect(SecretsKey, SecretsKey.derive(secret)).pipe(Layer.provide(Kdf.layerWebCrypto))

  /** The key from `KEY_ENCRYPTION_KEY`. Missing, it is a defect: the object can't keep secrets without it. */
  static readonly layerConfig = Layer.unwrap(
    Effect.map(Effect.orDie(Config.Redacted("KEY_ENCRYPTION_KEY")), SecretsKey.layer)
  )
}

/**
 * The learner's sealed secrets. Every write gets a fresh 96-bit nonce from `SecureRandom`, and every seal binds
 * `${learnerId}:${name}` in as associated data, so a row copied to another learner or another name won't open.
 */
export class SecretsRepo extends Context.Service<
  SecretsRepo,
  {
    readonly put: (name: string, value: Redacted.Redacted<string>) => Effect.Effect<SecretStatus, DbError>
    readonly status: (name: string) => Effect.Effect<Option.Option<SecretStatus>, DbError>
    readonly get: (name: string) => Effect.Effect<Option.Option<Redacted.Redacted<string>>, DbError | SecretUnreadable>
    /** Whether there was one to delete. */
    readonly delete: (name: string) => Effect.Effect<boolean, DbError>
  }
>()("@tutor/learner-store/repos/secrets/SecretsRepo") {
  static readonly make = Effect.fnUntraced(function* (learnerId: LearnerId) {
    const { db } = yield* LearnerDb
    const { key } = yield* SecretsKey
    const aead = yield* Aead.Aead
    const random = yield* SecureRandom.SecureRandom
    const aad = (name: string) => utf8.encode(`${learnerId}:${name}`)
    const statusOf = (row: { readonly lastFour: string; readonly updatedAt: number }): SecretStatus => ({
      lastFour: row.lastFour,
      updatedAt: DateTime.makeUnsafe(row.updatedAt)
    })

    const put = Effect.fn("SecretsRepo.put")(function* (name: string, value: Redacted.Redacted<string>) {
      const plain = Redacted.value(value)
      const nonce = yield* random.randomBytes(NONCE_BYTES)
      const sealed = yield* Effect.orDie(aead.encrypt(key, utf8.encode(plain), { nonce, aad: aad(name) }))
      const row = {
        name,
        ciphertext: Base64Url.encode(sealed),
        iv: Base64Url.encode(nonce),
        lastFour: plain.slice(-4),
        updatedAt: yield* nowMs
      }
      yield* db
        .insert(learnerSecrets)
        .values(row)
        .onConflictDoUpdate({
          target: learnerSecrets.name,
          set: { ciphertext: row.ciphertext, iv: row.iv, lastFour: row.lastFour, updatedAt: row.updatedAt }
        })
      return statusOf(row)
    })

    const find = (name: string) =>
      Effect.map(db.select().from(learnerSecrets).where(eq(learnerSecrets.name, name)), (rows) =>
        Option.fromUndefinedOr(rows[0])
      )

    const open = (row: typeof learnerSecrets.$inferSelect) =>
      Effect.gen(function* () {
        const unreadable = new SecretUnreadable({ secret: row.name })
        const parts = Result.all([Base64Url.decode(row.ciphertext), Base64Url.decode(row.iv)])
        if (Result.isFailure(parts)) return yield* unreadable
        const [sealed, nonce] = parts.success
        const opened = yield* aead
          .decrypt(key, sealed, { nonce, aad: aad(row.name) })
          .pipe(Effect.mapError(() => unreadable))
        return yield* Effect.try({ try: () => Redacted.make(fromUtf8.decode(opened)), catch: () => unreadable })
      })

    return SecretsRepo.of({
      put,
      status: (name) => Effect.map(find(name), Option.map(statusOf)),
      get: Effect.fn("SecretsRepo.get")(function* (name: string) {
        const row = yield* find(name)
        return Option.isNone(row) ? Option.none() : Option.some(yield* open(row.value))
      }),
      delete: (name) =>
        Effect.map(
          db.delete(learnerSecrets).where(eq(learnerSecrets.name, name)).returning({ name: learnerSecrets.name }),
          (rows) => rows.length > 0
        )
    })
  })

  /**
   * The repo for one learner's object, built on first use: `SecretsKey` from the context where a test or host gives
   * one, else from `KEY_ENCRYPTION_KEY`. An object that never touches a secret never needs the key.
   */
  static readonly lazy = Effect.fnUntraced(function* (learnerId: LearnerId) {
    const db = yield* LearnerDb
    const given = yield* Effect.serviceOption(SecretsKey)
    const repo = Layer.effect(SecretsRepo, SecretsRepo.make(learnerId)).pipe(
      Layer.provide([
        Option.match(given, { onNone: () => SecretsKey.layerConfig, onSome: (k) => Layer.succeed(SecretsKey, k) }),
        Aead.layerWebCrypto.pipe(Layer.provideMerge(SecureRandom.layerWebCrypto)),
        Layer.succeed(LearnerDb, db)
      ])
    )
    return yield* Effect.cached(Effect.scoped(Effect.map(Layer.build(repo), Context.get(SecretsRepo))))
  })
}
