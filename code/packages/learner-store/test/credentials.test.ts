import { describe, expect, it } from "@effect/vitest"
import { Duration, Effect, Option } from "effect"
import { Digest } from "effect/crypto"
import { TestClock } from "effect/testing"
import { client, TestLearner } from "./support.ts"

const utf8 = new TextEncoder()
const TOKEN = "stp_1_g_lrn_0123456789abcdef0123456789abcdef_AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA_BBBBBBBBBBBBBBBBBBBBBB"

const sha256 = (token: string) =>
  Digest.Digest.use((d) => d.digestHex(Digest.sha256, utf8.encode(token))).pipe(
    Effect.provide(Digest.layerWebCrypto),
    Effect.orDie
  )

/** Stores a token the edge minted: only its hash and display parts reach the object. */
const mint = (token: string, expiresInDays: number | null = 90) =>
  Effect.flatMap(sha256(token), (hash) =>
    client.mintCredential({
      name: "laptop",
      agent: "claude_code",
      scopes: ["tutor:read", "tutor:write"],
      expiresInDays,
      minted: { hash, prefix: token.slice(0, 13), lastFour: token.slice(-4) }
    })
  )

describe("credentials in the learner's object", () => {
  it.effect("authenticate the token they were minted for, and nothing else", () =>
    Effect.gen(function* () {
      const credential = yield* mint(TOKEN)
      expect(credential).toMatchObject({ name: "laptop", lastFour: "BBBB", scopes: ["tutor:read", "tutor:write"] })
      expect(Option.isSome(credential.expiresAt)).toBe(true)
      const found = yield* client.authenticate({ token: TOKEN })
      expect(Option.map(found, (c) => c.tokenId)).toEqual(Option.some(credential.tokenId))
      expect(yield* client.authenticate({ token: `${TOKEN.slice(0, -1)}C` })).toEqual(Option.none())
    }).pipe(Effect.provide(TestLearner))
  )

  it.effect("stop authenticating the moment they are revoked", () =>
    Effect.gen(function* () {
      const credential = yield* mint(TOKEN)
      yield* mint(`${TOKEN.slice(0, -4)}DDDD`)
      expect(yield* client.revokeCredential({ tokenId: credential.tokenId })).toBe(true)
      expect(yield* client.authenticate({ token: TOKEN })).toEqual(Option.none())
      expect(yield* client.revokeCredential({ tokenId: credential.tokenId })).toBe(false)
      expect((yield* client.listCredentials({})).map((c) => c.lastFour)).toEqual(["DDDD"])
    }).pipe(Effect.provide(TestLearner))
  )

  it.effect("expire, unless minted without an expiry", () =>
    Effect.gen(function* () {
      yield* mint(TOKEN, 1)
      const forever = `${TOKEN.slice(0, -4)}EEEE`
      const kept = yield* mint(forever, null)
      expect(kept.expiresAt).toEqual(Option.none())
      yield* TestClock.adjust(Duration.days(1))
      expect(yield* client.authenticate({ token: TOKEN })).toEqual(Option.none())
      expect(Option.isSome(yield* client.authenticate({ token: forever }))).toBe(true)
    }).pipe(Effect.provide(TestLearner))
  )

  it.effect("note when they were last used, at most hourly", () =>
    Effect.gen(function* () {
      yield* mint(TOKEN)
      const lastUsed = Effect.map(client.authenticate({ token: TOKEN }), (c) => Option.flatMap(c, (v) => v.lastUsedAt))
      const first = yield* lastUsed
      expect(Option.isSome(first)).toBe(true)
      yield* TestClock.adjust(Duration.minutes(30))
      expect(yield* lastUsed).toEqual(first)
      yield* TestClock.adjust(Duration.minutes(31))
      expect(yield* lastUsed).not.toEqual(first)
    }).pipe(Effect.provide(TestLearner))
  )
})
