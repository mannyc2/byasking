import { Config, Context, Effect, Layer, Option, Redacted, Schema } from "effect"
import { Digest, Mac, SecureRandom } from "effect/crypto"
import { Base64Url } from "effect/encoding"
import { LearnerId } from "@tutor/domain"
import type { Jurisdiction } from "@tutor/core"

/** Whether a bearer token uses the personal token prefix. */
export const isPersonalToken = (token: string) => token.startsWith("stp_")

/**
 * Personal tokens: `stp_<v>_<j>_<learnerId>_<random24>_<hmac16>`.
 *
 * `<v>` names the key that signed it, `<j>` the jurisdiction and `<learnerId>` the learner's Durable Object, so the
 * edge can route without a lookup. `<random24>` is 24 random bytes and `<hmac16>` the first 16 bytes of
 * HMAC-SHA256 over `stp|v<v>|<j>|<learnerId>|<random24>`, both base64url. The edge checks the tag in constant time
 * against the key ring before any I/O, so a forged or altered token never wakes an object. The object then checks
 * the token's SHA-256 against its own credentials table, which is where revocation lives.
 */
const RANDOM_BYTES = 24
const TAG_BYTES = 16
const SHAPE = /^stp_([1-9][0-9]{0,3})_([ge])_([A-Za-z0-9_-]{1,64})_([A-Za-z0-9_-]{32})_([A-Za-z0-9_-]{22})$/
const LEARNER = /^[A-Za-z0-9_-]{1,64}$/

const utf8 = new TextEncoder()

const signingInput = (version: number, jurisdiction: Jurisdiction, learnerId: string, random: string) =>
  utf8.encode(`stp|v${version}|${jurisdiction}|${learnerId}|${random}`)

/** What the edge learns from a token whose tag is right: enough to route it, nothing more. */
export interface ParsedEdgeToken {
  readonly version: number
  readonly jurisdiction: Jurisdiction
  readonly learnerId: LearnerId
}

/** A new token. `token` is shown once and never stored; the learner's object keeps `hash`, `prefix` and `lastFour`. */
export interface MintedToken {
  readonly token: string
  readonly hash: string
  readonly prefix: string
  readonly lastFour: string
}

/** The SHA-256 of a token, as lowercase hex: the only form of a token anything stores. */
export const hashToken = Effect.fn("hashToken")(function* (token: string) {
  const digest = yield* Digest.Digest
  return yield* digest.digestHex(Digest.sha256, utf8.encode(token))
})

export class TokenKeyRingInvalid extends Schema.TaggedError<TokenKeyRingInvalid, { readonly brand: unique symbol }>()(
  "TokenKeyRingInvalid",
  {
    reason: Schema.String
  }
) {
  override get message() {
    return `The token key ring can't be built. ${this.reason}. Fix: set TOKEN_EDGE_KEY_V<n> for the active version.`
  }
}

/** A version a token can name. */
const checkVersion = (version: number) =>
  Number.isInteger(version) && version >= 1 && version <= 9999
    ? Effect.void
    : Effect.fail(new TokenKeyRingInvalid({ reason: `Key version ${version} isn't a whole number from 1 to 9999` }))

/** The HMAC keys for personal tokens, by version. New tokens use `active`; older versions still verify until removed. */
export class TokenKeyRing extends Context.Service<
  TokenKeyRing,
  {
    readonly active: number
    readonly keys: ReadonlyMap<number, Mac.Key>
  }
>()("@tutor/auth/tokens/TokenKeyRing") {
  /** Builds a ring from secrets. Each secret's UTF-8 bytes are its key. */
  static readonly make = Effect.fn("TokenKeyRing.make")(function* (
    active: number,
    secrets: Iterable<readonly [number, Redacted.Redacted<string>]>
  ) {
    const keys = new Map<number, Mac.Key>()
    for (const [version, secret] of secrets) {
      yield* checkVersion(version)
      keys.set(version, yield* Mac.key(Mac.hmacSha256, utf8.encode(Redacted.value(secret))))
    }
    if (!keys.has(active))
      return yield* new TokenKeyRingInvalid({ reason: `There is no key for active version ${active}` })
    return TokenKeyRing.of({ active, keys })
  })

  static readonly layer = (active: number, secrets: Iterable<readonly [number, Redacted.Redacted<string>]>) =>
    Layer.effect(TokenKeyRing, TokenKeyRing.make(active, secrets))

  /**
   * From the environment: `TOKEN_EDGE_KEY_VERSION` (default 1) is the active version, and `TOKEN_EDGE_KEY_V<n>` the
   * key of each version up to it (`TOKEN_EDGE_KEY` stands in for v1). Rotate by adding the next version and raising
   * the active one; retire a version by removing its key, which stops its tokens at the edge.
   */
  static readonly layerConfig = Layer.effect(
    TokenKeyRing,
    Effect.gen(function* () {
      const active = yield* Config.Int("TOKEN_EDGE_KEY_VERSION").pipe(Config.withDefault(1))
      // Checked before the loop, which would otherwise look up as many keys as a mistyped version says.
      yield* checkVersion(active)
      const secrets: Array<readonly [number, Redacted.Redacted<string>]> = []
      for (let version = 1; version <= active; version++) {
        const named = Config.Redacted(`TOKEN_EDGE_KEY_V${version}`)
        const secret = yield* Config.option(
          version === 1 ? Config.orElse(named, () => Config.Redacted("TOKEN_EDGE_KEY")) : named
        )
        if (Option.isSome(secret)) secrets.push([version, secret.value])
      }
      return yield* TokenKeyRing.make(active, secrets)
    })
  )
}

/** Mints personal tokens and checks them at the edge: pure CPU, no I/O, no Durable Object. */
export class TokenEdgeVerifier extends Context.Service<
  TokenEdgeVerifier,
  {
    readonly mint: (input: {
      readonly learnerId: LearnerId
      readonly jurisdiction: Jurisdiction
    }) => Effect.Effect<MintedToken>
    /** The token's route when its shape and tag are right under a key the ring still has; none otherwise. */
    readonly verifyEdge: (token: string) => Effect.Effect<Option.Option<ParsedEdgeToken>>
  }
>()("@tutor/auth/tokens/TokenEdgeVerifier") {
  static readonly layer = Layer.effect(
    TokenEdgeVerifier,
    Effect.gen(function* () {
      const ring = yield* TokenKeyRing
      const mac = yield* Mac.Mac
      const random = yield* SecureRandom.SecureRandom
      const digest = yield* Digest.Digest

      /** The base64url of the truncated tag. Signing can only fail on a bad key, which the ring already refused. */
      const tagOf = (key: Mac.Key, data: Uint8Array) =>
        mac.sign(key, data).pipe(
          Effect.map((tag) => Base64Url.encode(tag.subarray(0, TAG_BYTES))),
          Effect.orDie
        )

      const mint = Effect.fn("TokenEdgeVerifier.mint")(function* (input: {
        readonly learnerId: LearnerId
        readonly jurisdiction: Jurisdiction
      }) {
        if (!LEARNER.test(input.learnerId))
          return yield* Effect.die(`Learner id ${input.learnerId} can't go in a token`)
        const key = ring.keys.get(ring.active)
        if (key === undefined) return yield* Effect.die("The key ring has no active key")
        const body = Base64Url.encode(yield* random.randomBytes(RANDOM_BYTES))
        const tag = yield* tagOf(key, signingInput(ring.active, input.jurisdiction, input.learnerId, body))
        const head = `stp_${ring.active}_${input.jurisdiction}`
        const token = `${head}_${input.learnerId}_${body}_${tag}`
        const hash = yield* digest.digestHex(Digest.sha256, utf8.encode(token))
        return { token, hash, prefix: `${head}_${body.slice(0, 4)}`, lastFour: token.slice(-4) }
      })

      const verifyEdge = Effect.fn("TokenEdgeVerifier.verifyEdge")(function* (token: string) {
        const match = SHAPE.exec(token)
        if (match === null) return Option.none<ParsedEdgeToken>()
        const [, v = "", j = "", learnerId = "", body = "", tag = ""] = match
        const version = Number(v)
        const jurisdiction: Jurisdiction = j === "e" ? "e" : "g"
        const key = ring.keys.get(version)
        if (key === undefined) return Option.none<ParsedEdgeToken>()
        const expected = yield* tagOf(key, signingInput(version, jurisdiction, learnerId, body))
        // Compare the encoded tags, so a token whose last character only differs in unused bits is still refused.
        return Mac.timingSafeEqual(utf8.encode(expected), utf8.encode(tag))
          ? Option.some<ParsedEdgeToken>({ version, jurisdiction, learnerId: LearnerId.make(learnerId) })
          : Option.none<ParsedEdgeToken>()
      })

      return TokenEdgeVerifier.of({ mint, verifyEdge })
    })
  )

  /** The verifier on WebCrypto, as Workers and Node both have it. Still needs a {@link TokenKeyRing}. */
  static readonly layerWebCrypto = TokenEdgeVerifier.layer.pipe(
    Layer.provide(Layer.mergeAll(Mac.layerWebCrypto, Digest.layerWebCrypto)),
    Layer.provide(SecureRandom.layerWebCrypto)
  )
}
