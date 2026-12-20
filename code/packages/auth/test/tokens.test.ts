import { describe, expect, it } from "@effect/vitest"
import { ConfigProvider, Effect, Exit, Layer, Option, Redacted } from "effect"
import { Digest } from "effect/crypto"
import { LearnerId } from "@tutor/domain"
import { hashToken, TokenEdgeVerifier, TokenKeyRing } from "../src/index.ts"

const learnerId = LearnerId.make("lrn_0123456789abcdef0123456789abcdef")
const secret = (s: string) => Redacted.make(s)

/** A verifier on its own key ring. Nothing else is provided: no database, no object, so verification can't do I/O. */
const verifier = (active: number, keys: ReadonlyArray<readonly [number, string]>) =>
  TokenEdgeVerifier.layerWebCrypto.pipe(
    Layer.provide(
      TokenKeyRing.layer(
        active,
        keys.map(([v, s]) => [v, secret(s)] as const)
      )
    )
  )

const v1 = verifier(1, [[1, "key-one-0123456789abcdef0123456789"]])
const v1v2 = verifier(2, [
  [1, "key-one-0123456789abcdef0123456789"],
  [2, "key-two-0123456789abcdef0123456789"]
])
const v2Only = verifier(2, [[2, "key-two-0123456789abcdef0123456789"]])
const forger = verifier(1, [[1, "not-the-real-key-000000000000000000"]])

const mint = (jurisdiction: "g" | "e" = "g") => TokenEdgeVerifier.use((t) => t.mint({ learnerId, jurisdiction }))
const verify = (token: string) => TokenEdgeVerifier.use((t) => t.verifyEdge(token))

/** Changes the character at `index` to another one from the base64url alphabet. */
const flip = (token: string, index: number) => {
  const i = index < 0 ? token.length + index : index
  return token.slice(0, i) + (token[i] === "A" ? "B" : "A") + token.slice(i + 1)
}

describe("keyed HMAC personal tokens", () => {
  it.effect("mints stp_<v>_<j>_<learnerId>_<random24>_<hmac16> and verifies it at the edge", () =>
    Effect.gen(function* () {
      const minted = yield* mint("e")
      expect(minted.token).toMatch(/^stp_1_e_lrn_[0-9a-f]{32}_[A-Za-z0-9_-]{32}_[A-Za-z0-9_-]{22}$/)
      expect(minted.prefix).toMatch(/^stp_1_e_[A-Za-z0-9_-]{4}$/)
      expect(minted.lastFour).toBe(minted.token.slice(-4))
      expect(minted.hash).toMatch(/^[0-9a-f]{64}$/)
      expect(minted.hash).toBe(yield* hashToken(minted.token).pipe(Effect.provide(Digest.layerWebCrypto)))
      expect(yield* verify(minted.token)).toEqual(Option.some({ version: 1, jurisdiction: "e", learnerId }))
    }).pipe(Effect.provide(v1))
  )

  it.effect("mints a different token every time", () =>
    Effect.gen(function* () {
      const a = yield* mint()
      const b = yield* mint()
      expect(a.token).not.toBe(b.token)
      expect(a.hash).not.toBe(b.hash)
    }).pipe(Effect.provide(v1))
  )

  it.effect("refuses any tampered character: random part, tag, learner, jurisdiction or version", () =>
    Effect.gen(function* () {
      const { token } = yield* mint()
      const parts = token.split("_")
      const tampered = [
        flip(token, -30), // inside the random part
        flip(token, -1), // the tag's last character, including its unused low bits
        flip(token, -10), // inside the tag
        token.replace("lrn_0123", "lrn_1123"),
        token.replace("stp_1_g_", "stp_1_e_"),
        token.replace("stp_1_", "stp_2_"),
        `${parts.slice(0, -1).join("_")}_${"A".repeat(22)}`
      ]
      for (const t of tampered) expect(yield* verify(t)).toEqual(Option.none())
    }).pipe(Effect.provide(v1))
  )

  it.effect("refuses malformed tokens without looking anything up", () =>
    Effect.gen(function* () {
      for (const t of [
        "",
        "stp_",
        "sta_1_g_lrn_x_a_b",
        "stp_0_g_lrn_1_" + "A".repeat(32) + "_" + "A".repeat(22),
        "Bearer xyz"
      ]) {
        expect(yield* verify(t)).toEqual(Option.none())
      }
    }).pipe(Effect.provide(v1))
  )

  // The two rings are built one after the other: Layer memoizes the shared verifier layer within a scope, so nesting
  // one provide inside the other would sign both tokens with whichever ring was built first.
  it.effect("refuses a well-formed token forged under another key", () =>
    Effect.gen(function* () {
      const forged = yield* mint().pipe(Effect.provide(forger))
      const genuine = yield* mint().pipe(Effect.provide(v1))
      expect(forged.token).toMatch(/^stp_1_g_/)
      expect(yield* verify(forged.token).pipe(Effect.provide(v1))).toEqual(Option.none())
      expect(yield* verify(genuine.token).pipe(Effect.provide(forger))).toEqual(Option.none())
      expect(Option.isSome(yield* verify(genuine.token).pipe(Effect.provide(v1)))).toBe(true)
    })
  )
})

describe("key rotation", () => {
  it.effect("mints with the active version and still verifies older ones until they are retired", () =>
    Effect.gen(function* () {
      const old = yield* mint().pipe(Effect.provide(v1))
      const current = yield* mint().pipe(Effect.provide(v1v2))
      expect(current.token.startsWith("stp_2_g_")).toBe(true)

      const both = yield* Effect.all([verify(old.token), verify(current.token)]).pipe(Effect.provide(v1v2))
      expect(both.map(Option.isSome)).toEqual([true, true])

      const retired = yield* Effect.all([verify(old.token), verify(current.token)]).pipe(Effect.provide(v2Only))
      expect(retired.map(Option.isSome)).toEqual([false, true])
    })
  )

  it.effect("reads the ring from the environment, with TOKEN_EDGE_KEY standing in for v1", () =>
    Effect.gen(function* () {
      const env = (record: Record<string, string>) =>
        TokenEdgeVerifier.layerWebCrypto.pipe(
          Layer.provide(TokenKeyRing.layerConfig),
          Layer.provide(ConfigProvider.layer(ConfigProvider.fromEnvRecord(record)))
        )
      const old = yield* mint().pipe(Effect.provide(env({ TOKEN_EDGE_KEY: "key-one-0123456789abcdef0123456789" })))
      const rotated = env({
        TOKEN_EDGE_KEY_VERSION: "2",
        TOKEN_EDGE_KEY_V1: "key-one-0123456789abcdef0123456789",
        TOKEN_EDGE_KEY_V2: "key-two-0123456789abcdef0123456789"
      })
      const current = yield* mint().pipe(Effect.provide(rotated))
      expect(current.token.startsWith("stp_2_")).toBe(true)
      expect(Option.isSome(yield* verify(old.token).pipe(Effect.provide(rotated)))).toBe(true)

      const missing = yield* Effect.exit(mint().pipe(Effect.provide(env({ TOKEN_EDGE_KEY_VERSION: "3" }))))
      expect(Exit.isFailure(missing)).toBe(true)
    })
  )

  it.effect.each(["0", "-1", "10000", "2147483647"])("refuses version %s before looking any key up", (version) =>
    Effect.gen(function* () {
      const looked: Array<string> = []
      const env = ConfigProvider.fromEnvRecord({ TOKEN_EDGE_KEY_VERSION: version, TOKEN_EDGE_KEY: "key-one" })
      const watched = ConfigProvider.make((path) => {
        looked.push(path.join("_"))
        return env.load(path)
      })
      const error = yield* Layer.build(TokenKeyRing.layerConfig).pipe(
        Effect.provide(ConfigProvider.layer(watched)),
        Effect.scoped,
        Effect.flip
      )
      expect(error._tag).toBe("TokenKeyRingInvalid")
      expect(looked.filter((name) => name !== "TOKEN_EDGE_KEY_VERSION")).toEqual([])
    })
  )

  it.effect("refuses a ring without a key for its active version", () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(TokenKeyRing.make(2, [[1, secret("k")]]))
      expect(error._tag).toBe("TokenKeyRingInvalid")
      expect(error.message).toContain("Fix:")
    })
  )
})
