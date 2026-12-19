// INTEGRATION: replace with @tutor/core / @tutor/auth / @tutor/learner-store exports after merging lanes 2 & 3
import { Context, Effect, Layer, Option, Redacted, Result } from "effect"
import { Digest, Mac, SecureRandom } from "effect/crypto"
import * as Base64Url from "effect/encoding/Base64Url"
import { LearnerId } from "@tutor/domain"
import type { Jurisdiction } from "./v3Bridge.ts"

/**
 * Personal tokens: `stp_<v>_<j>_<learnerId>_<random24>_<hmac16>`. The last two fields have fixed lengths and base64url
 * has `_` in its alphabet, as learner ids may, so the token is read from both ends and never split on `_`.
 */
const SHAPE = /^stp_([1-9][0-9]{0,3})_([ge])_([A-Za-z0-9_-]{1,64})_([A-Za-z0-9_-]{32})_([A-Za-z0-9_-]{22})$/
const TAG_BYTES = 16
const utf8 = (text: string) => new TextEncoder().encode(text)
const signed = (version: string, jurisdiction: string, learnerId: string, random: string) =>
  utf8(`stp|v${version}|${jurisdiction}|${learnerId}|${random}`)

export const isPersonalToken = (token: string) => token.startsWith("stp_")

export interface ParsedEdgeToken {
  readonly version: number
  readonly jurisdiction: Jurisdiction
  readonly learnerId: LearnerId
  /** SHA-256 of the whole token, in hex: what the learner's object looks it up by. */
  readonly hash: string
}

/** The keys that sign personal tokens, by version. Old versions stay until the last token under them is gone. */
export class TokenKeyRing extends Context.Service<TokenKeyRing, {
  readonly active: number
  readonly keys: ReadonlyMap<number, Mac.Key>
}>()("tutor/auth/TokenKeyRing") {
  static readonly make = (active: number, secrets: ReadonlyArray<readonly [number, Redacted.Redacted]>) =>
    Effect.forEach(secrets, ([version, secret]) =>
      Effect.map(Mac.key(Mac.hmacSha256, utf8(Redacted.value(secret))), (key) => [version, key] as const)).pipe(
        Effect.orDie,
        Effect.map((entries) => TokenKeyRing.of({ active, keys: new Map(entries) }))
      )
}

export class TokenEdgeVerifier extends Context.Service<TokenEdgeVerifier, {
  readonly mint: (owner: { readonly learnerId: LearnerId; readonly jurisdiction: Jurisdiction }) => Effect.Effect<{
    readonly token: Redacted.Redacted
    readonly hash: string
    readonly prefix: string
    readonly lastFour: string
  }>
  /** None for a token no key here signed. No I/O, so a forged token never wakes a learner's object. */
  readonly verifyEdge: (token: string) => Effect.Effect<Option.Option<ParsedEdgeToken>>
}>()("tutor/auth/TokenEdgeVerifier") {
  static readonly layer = Layer.effect(
    TokenEdgeVerifier,
    Effect.gen(function*() {
      const mac = yield* Mac.Mac
      const digest = yield* Digest.Digest
      const random = yield* SecureRandom.SecureRandom
      const ring = yield* TokenKeyRing
      const tagOf = (key: Mac.Key, data: Uint8Array) =>
        Effect.map(Effect.orDie(mac.sign(key, data)), (tag) => tag.slice(0, TAG_BYTES))

      const mint = Effect.fn("TokenEdgeVerifier.mint")(function*(
        owner: { readonly learnerId: LearnerId; readonly jurisdiction: Jurisdiction }
      ) {
        const key = yield* Effect.fromNullishOr(ring.keys.get(ring.active)).pipe(Effect.orDie)
        const body = Base64Url.encode(yield* random.randomBytes(24))
        const version = String(ring.active)
        const tag = yield* tagOf(key, signed(version, owner.jurisdiction, owner.learnerId, body))
        const token = `stp_${version}_${owner.jurisdiction}_${owner.learnerId}_${body}_${Base64Url.encode(tag)}`
        return {
          token: Redacted.make(token),
          hash: yield* digest.digestHex(Digest.sha256, utf8(token)),
          prefix: `stp_${version}_${owner.jurisdiction}`,
          lastFour: token.slice(-4)
        }
      })

      const verifyEdge = Effect.fn("TokenEdgeVerifier.verifyEdge")(function*(token: string) {
        const match = SHAPE.exec(token)
        if (match === null) return Option.none<ParsedEdgeToken>()
        const [, version = "", jurisdiction = "", learnerId = "", body = "", tag = ""] = match
        const key = ring.keys.get(Number(version))
        const given = Base64Url.decode(tag)
        if (key === undefined || Result.isFailure(given)) return Option.none<ParsedEdgeToken>()
        const expected = yield* tagOf(key, signed(version, jurisdiction, learnerId, body))
        if (!Mac.timingSafeEqual(expected, given.success)) return Option.none<ParsedEdgeToken>()
        return Option.some<ParsedEdgeToken>({
          version: Number(version),
          jurisdiction: jurisdiction === "e" ? "e" : "g",
          learnerId: LearnerId.make(learnerId),
          hash: yield* digest.digestHex(Digest.sha256, utf8(token))
        })
      })

      return { mint, verifyEdge }
    })
  )
}
