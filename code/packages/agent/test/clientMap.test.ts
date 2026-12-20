import { describe, expect, it } from "@effect/vitest"
import { Effect, Equal, Hash, Layer, Option, Redacted } from "effect"
import { Digest } from "effect/crypto"
import { AiError, LanguageModel } from "effect/ai"
import { LearnerId } from "@tutor/domain"
import { ClientMap, KeyRef, keyRef, PlatformKey } from "../src/clientMap.ts"
import { EntitlementGate } from "../src/entitlement.ts"
import { ByoKeyRejected } from "../src/errors.ts"
import { byoProblemOf, ModelAccess } from "../src/modelAccess.ts"
import { fakeHttp, reply, unauthorized } from "./support/http.ts"

const learner = LearnerId.make("ln_1")
const BYO = Redacted.make("sk-ant-learner-0123456789abcdef")
const OURS = Redacted.make("sk-ant-platform-0123456789abcdef")

/** A gate that fails the test if anything asks it: a learner's own key must never reach our budget. */
const Untouchable = Layer.succeed(EntitlementGate, {
  checkBudget: () => Effect.die(new Error("the gate was consulted")),
  recordUsage: () => Effect.die(new Error("usage was recorded"))
})

const access = (
  answer: (request: Request) => Response,
  gate: Layer.Layer<EntitlementGate> = Untouchable,
  platform: Option.Option<Redacted.Redacted<string>> = Option.some(OURS)
) => {
  const http = fakeHttp(answer)
  const layer = ModelAccess.layer.pipe(
    Layer.provide(Layer.mergeAll(ClientMap.layer, gate, Layer.succeed(PlatformKey, platform), Digest.layerWebCrypto)),
    Layer.provide(http.layer)
  )
  return { layer, requests: http.requests }
}

const keysSent = (requests: ReadonlyArray<{ readonly headers: Headers }>) =>
  requests.map((request) => request.headers.get("x-api-key"))

/** Grants a model, then asks it one thing, as a turn would. */
const ask = (byo: Option.Option<Redacted.Redacted<string>>) =>
  Effect.gen(function* () {
    const grant = yield* ModelAccess.use((models) => models.grant(learner, byo, "turn"))
    const response = yield* LanguageModel.generateText({ prompt: "hello" }).pipe(
      Effect.provide(grant.model),
      Effect.mapError(grant.refine)
    )
    return { grant, text: response.text }
  })

describe("ModelAccess with the learner's own key", () => {
  it.effect("fails with ByoKeyRejected and never falls back to our key", () =>
    Effect.gen(function* () {
      const world = access(unauthorized)
      const error = yield* Effect.flip(ask(Option.some(BYO)).pipe(Effect.provide(world.layer)))
      expect(error).toBeInstanceOf(ByoKeyRejected)
      expect(error).toMatchObject({ _tag: "ByoKeyRejected", problem: "invalid" })
      expect(world.requests.length).toBeGreaterThan(0)
      expect(keysSent(world.requests).every((key) => key === Redacted.value(BYO))).toBe(true)
      expect(keysSent(world.requests)).not.toContain(Redacted.value(OURS))
    })
  )

  it.effect("refuses a malformed key before any request", () =>
    Effect.gen(function* () {
      const world = access(() => reply("never"))
      const error = yield* Effect.flip(ask(Option.some(Redacted.make("not-a-key"))).pipe(Effect.provide(world.layer)))
      expect(error).toMatchObject({ _tag: "ByoKeyRejected", problem: "malformed" })
      expect(world.requests).toEqual([])
    })
  )

  it.effect("runs on that key only, free, even when our key and a paid plan are there", () =>
    Effect.gen(function* () {
      const world = access(() => reply("Hello."))
      const { grant, text } = yield* ask(Option.some(BYO)).pipe(Effect.provide(world.layer))
      expect(text).toBe("Hello.")
      expect(grant.payer).toBe("byo")
      yield* grant.charge("beat")
      yield* grant.recordUsage(10_000)
      expect(keysSent(world.requests)).toEqual([Redacted.value(BYO)])
    })
  )

  it("names why the provider refused the key", () => {
    const of = (reason: AiError.AiErrorReason) => byoProblemOf(AiError.make({ module: "T", method: "t", reason }))
    expect(of(new AiError.AuthenticationError({ kind: "InvalidKey" }))).toEqual(Option.some("invalid"))
    expect(of(new AiError.AuthenticationError({ kind: "ExpiredKey" }))).toEqual(Option.some("expired"))
    expect(of(new AiError.AuthenticationError({ kind: "InsufficientPermissions" }))).toEqual(Option.some("forbidden"))
    expect(of(new AiError.QuotaExhaustedError({}))).toEqual(Option.some("out_of_credit"))
    expect(of(new AiError.ContentPolicyError({ description: "no" }))).toEqual(Option.none())
  })
})

describe("ModelAccess on our key", () => {
  it.effect("needs the paid plan", () =>
    Effect.gen(function* () {
      const world = access(() => reply("Hello."), EntitlementGate.byoOnly)
      const error = yield* Effect.flip(ask(Option.none()).pipe(Effect.provide(world.layer)))
      expect(error).toMatchObject({ _tag: "NotEntitled", use: "turn" })
      expect(world.requests).toEqual([])
    })
  )

  it.effect("runs on our key, counts usage, warns at 80% and stops at the cap", () =>
    Effect.gen(function* () {
      const gate = EntitlementGate.memory({ paid: [learner], monthlyTokens: 100 })
      const world = access(() => reply("Hello."), gate)
      const run = Effect.gen(function* () {
        const { grant } = yield* ask(Option.none())
        expect(grant.payer).toBe("platform")
        yield* grant.recordUsage(85)
        const status = yield* EntitlementGate.use((g) => g.checkBudget(learner, "beat"))
        expect(status).toEqual({ usedTokens: 85, limitTokens: 100, warn: true })
        yield* grant.recordUsage(15)
        return yield* Effect.flip(grant.charge("beat"))
      })
      const error = yield* run.pipe(Effect.provide(Layer.merge(world.layer, gate)))
      expect(error).toMatchObject({ _tag: "BudgetExhausted", use: "beat", limitTokens: 100 })
      expect(keysSent(world.requests)).toEqual([Redacted.value(OURS)])
    })
  )

  it.effect("leaves our own key's errors as they are", () =>
    Effect.gen(function* () {
      const world = access(unauthorized, EntitlementGate.memory({ paid: [learner], monthlyTokens: 100 }))
      const error = yield* Effect.flip(ask(Option.none()).pipe(Effect.provide(world.layer)))
      expect(AiError.isAiError(error)).toBe(true)
    })
  )
})

describe("KeyRef", () => {
  it.effect("is told apart by digest and model, and never shows the key", () =>
    Effect.gen(function* () {
      const [a, b, c] = yield* Effect.all([keyRef(BYO), keyRef(Redacted.make(Redacted.value(BYO))), keyRef(OURS)])
      expect(Equal.equals(a, b)).toBe(true)
      expect(Hash.hash(a)).toBe(Hash.hash(b))
      expect(Equal.equals(a, c)).toBe(false)
      expect(a).toBeInstanceOf(KeyRef)
      for (const shown of [String(a), JSON.stringify(a)]) {
        expect(shown).not.toContain(Redacted.value(BYO))
        expect(shown).toContain("sha256:")
      }
    }).pipe(Effect.provide(Digest.layerWebCrypto))
  )
})
