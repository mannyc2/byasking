import { describe, expect, it } from "@effect/vitest"
import { ConfigProvider, DateTime, Effect, Layer, Option } from "effect"
import { TestClock } from "effect/testing"
import { BillingRepo } from "../src/db/repo.ts"
import { type AgentUse, BudgetExhausted, ByoKeyProblem } from "../src/errors.ts"
import { byoKey, FreeUse, freeUseFromConfig, type ModelCall, noByoKey, SpendGovernance } from "../src/governance.ts"
import { costOf, isPriced } from "../src/pricing.ts"
import { periodAt } from "../src/schema.ts"
import { ada, bob, governed, NOON, subscribe, subscription } from "./support/world.ts"
import { testOver } from "../../domain/test/effectTest.ts"

const HAIKU = "claude-haiku-5-5"
/** One Haiku call of 1,000 tokens in and 200 out: 10,000 and 10,000 micro-cents. */
const CALL = 20_000
const call = (over: Partial<ModelCall> = {}): ModelCall => ({
  learnerId: ada,
  payer: "platform",
  source: "chat",
  model: HAIKU,
  tokens: { input: 1000, output: 200 },
  ...over
})
const authorize = (key = noByoKey, learnerId = ada, use: AgentUse = "turn") =>
  SpendGovernance.use((governance) => governance.authorize(learnerId, key, use))
const record = (over: Partial<ModelCall> = {}) => SpendGovernance.use((governance) => governance.record(call(over)))
const atNoon = TestClock.setTime(NOON * 1000)
const monthKey = Effect.map(DateTime.now, (now) => periodAt(now).monthKey)
const ledger = Effect.flatMap(monthKey, (month) => BillingRepo.use((repo) => repo.monthUsage(ada, month)))
const onPro = Effect.andThen(atNoon, subscribe(subscription("active")))

const test = testOver(governed(CALL))

describe("costOf", () => {
  it("prices a call to the micro-cent from Anthropic's list prices", () => {
    expect(costOf(HAIKU, { input: 1000, output: 200 })).toBe(CALL)
    expect(costOf("claude-sonnet-5-5", { input: 1, output: 1 })).toBe(200 + 1000)
    expect(costOf("claude-opus-5-5", { input: 50_000, output: 15_000 })).toBe(50 * 1_000_000)
    // The worked example on Anthropic's pricing page, less its runtime: $0.348.
    expect(costOf("claude-opus-5-5", { input: 50_000, cacheRead: 40_000, output: 15_000 })).toBe(34.8 * 1_000_000)
    expect(costOf("claude-haiku-4-5-20251001", { input: 1000, output: 0 })).toBe(100_000)
    expect(costOf(HAIKU, { input: 0, output: 0 })).toBe(0)
  })

  it("charges a cache write a quarter more, and rounds a part of a micro-cent up", () => {
    expect(costOf(HAIKU, { input: 1000, cacheWrite: 1000, output: 0 })).toBe(12_500)
    expect(costOf(HAIKU, { input: 1, cacheWrite: 1, output: 0 })).toBe(13)
  })

  it("charges Haiku 5.5 more for the whole call once its prompt passes 100,000 tokens", () => {
    expect(costOf(HAIKU, { input: 100_000, output: 1000 })).toBe(1_000_000 + 50_000)
    expect(costOf(HAIKU, { input: 100_001, output: 1000 })).toBe(5_000_050 + 250_000)
    expect(costOf(HAIKU, { input: 100_001, cacheRead: 100_001, output: 0 })).toBe(500_005)
  })

  it("charges a model it doesn't know as the dearest, so a new one can't spend unseen", () => {
    expect(isPriced("claude-next-9")).toBe(false)
    expect(isPriced("toString")).toBe(false)
    expect(costOf("claude-next-9", { input: 1000, output: 0 })).toBe(1_000_000)
  })
})

describe("SpendGovernance on the paid plan", () => {
  it.effect("counts chat, grader and beat-writer spend together, warns at 80% and stops at 100%", () =>
    Effect.gen(function* () {
      yield* onPro
      expect(yield* authorize()).toBe("platform")
      for (const source of ["chat", "chat", "chat", "grader", "grader", "grader", "beat_writer"] as const) {
        expect(yield* record({ source })).toMatchObject({ warningAt80: false, exhausted: false })
      }
      expect(yield* record({ source: "beat_writer" })).toEqual({
        monthKey: "2026-12",
        usedMicroCents: 8 * CALL,
        capMicroCents: 10 * CALL,
        percentUsed: 80,
        warningAt80: true,
        exhausted: false,
        byoActive: false
      })
      // A warning is only that: the plan still pays.
      expect(yield* authorize()).toBe("platform")
      expect(yield* record()).toMatchObject({ percentUsed: 90, warningAt80: true, exhausted: false })
      expect(yield* record()).toMatchObject({ percentUsed: 100, warningAt80: true, exhausted: true })

      const error = yield* Effect.flip(authorize())
      expect(error).toBeInstanceOf(BudgetExhausted)
      expect(error).toMatchObject({ use: "turn", capMicroCents: 10 * CALL })
      expect(error.message).toContain("add your own model key in Settings")
      expect(error.message).toContain("2027-01-01")
    }).pipe(Effect.provide(governed(10 * CALL)))
  )

  test("rounds the share down, so 99.9% is never shown as spent", function* () {
    yield* onPro
    expect(yield* record({ tokens: { input: 1999, output: 0 } })).toMatchObject({ percentUsed: 99, exhausted: false })
    expect(yield* authorize()).toBe("platform")
  })

  test("starts over with the month, and keeps each learner's budget apart", function* () {
    yield* onPro
    yield* subscribe(subscription("active", { learnerId: bob, customerId: "cus_bob", subscriptionId: "sub_bob" }))
    yield* record()
    expect(yield* Effect.flip(authorize())).toMatchObject({ _tag: "BudgetExhausted" })
    expect(yield* authorize(noByoKey, bob)).toBe("platform")
    yield* TestClock.setTime(DateTime.toEpochMillis(DateTime.makeUnsafe("2026-12-31T23:59:59Z")))
    expect(yield* Effect.flip(authorize())).toMatchObject({ _tag: "BudgetExhausted" })
    yield* TestClock.adjust("1 seconds")
    expect(yield* authorize()).toBe("platform")
  })

  it.effect("pays only while the subscription is paid up", () =>
    Effect.gen(function* () {
      yield* atNoon
      expect(yield* Effect.flip(authorize())).toMatchObject({ _tag: "NotEntitled", use: "turn" })
      yield* subscribe(subscription("trialing"))
      expect(yield* authorize()).toBe("platform")
      yield* subscribe(subscription("past_due"))
      const unpaid = yield* Effect.flip(authorize())
      expect(unpaid).toMatchObject({ _tag: "NotEntitled", status: "past_due" })
      expect(unpaid.message).toContain("update your card")
      yield* subscribe(subscription("canceled"))
      expect(yield* Effect.flip(authorize())).toMatchObject({ _tag: "NotEntitled", status: "canceled" })
    }).pipe(Effect.provide(governed(10 * CALL)))
  )

  it.effect("a budget of nothing pays for nothing", () =>
    Effect.gen(function* () {
      yield* onPro
      expect(yield* Effect.flip(authorize())).toMatchObject({ _tag: "BudgetExhausted" })
    }).pipe(Effect.provide(governed(0)))
  )

  it.effect("breaks the month down by what spent it", () =>
    Effect.gen(function* () {
      yield* onPro
      yield* record()
      yield* record()
      yield* record({ source: "grader", tokens: { input: 500, output: 100 } })
      const { period, sources, spend } = yield* SpendGovernance.use((governance) => governance.usage(ada, noByoKey))
      expect(sources).toEqual([
        { source: "chat", calls: 2, inputTokens: 2000, outputTokens: 400, microCents: 2 * CALL },
        { source: "grader", calls: 1, inputTokens: 500, outputTokens: 100, microCents: CALL / 2 },
        { source: "beat_writer", calls: 0, inputTokens: 0, outputTokens: 0, microCents: 0 },
        { source: "narration", calls: 0, inputTokens: 0, outputTokens: 0, microCents: 0 },
        { source: "course_draft", calls: 0, inputTokens: 0, outputTokens: 0, microCents: 0 }
      ])
      expect(spend.usedMicroCents).toBe(sources.reduce((sum, { microCents }) => sum + microCents, 0))
      expect(DateTime.formatIso(period.endsAt)).toBe("2027-01-01T00:00:00.000Z")
    }).pipe(Effect.provide(governed(10 * CALL)))
  )
})

describe("SpendGovernance for someone who pays nothing", () => {
  const free = testOver(governed(CALL, { lessonMicroCents: 2 * CALL, drafts: 2, monthMicroCents: 5 * CALL }))
  const given = (over: Partial<ModelCall> = {}) => record({ payer: "free", ...over })
  const draft = authorize(noByoKey, ada, "draft")

  free("gives one lesson's worth of our model for good, and the next month brings no more", function* () {
    yield* atNoon
    expect(yield* authorize()).toBe("free")
    // Nothing about a budget is ever shown to them.
    expect(yield* given()).toMatchObject({ capMicroCents: 0, warningAt80: false, exhausted: false })
    expect(yield* authorize(noByoKey, ada, "grade")).toBe("free")
    yield* given({ source: "grader" })
    const refused = yield* Effect.flip(authorize())
    expect(refused).toMatchObject({ _tag: "NotEntitled", use: "turn", freeUsed: true })
    expect(refused.message).toContain("Your free lesson is used up")
    yield* TestClock.adjust("60 days")
    expect(yield* Effect.flip(authorize())).toMatchObject({ freeUsed: true })
    expect(yield* authorize(noByoKey, bob)).toBe("free")
  })

  free("counts course drafts by number, apart from the lesson", function* () {
    yield* atNoon
    for (const _ of [1, 2]) {
      expect(yield* draft).toBe("free")
      yield* given({ source: "course_draft" })
    }
    const refused = yield* Effect.flip(draft)
    expect(refused).toMatchObject({ use: "draft", freeUsed: true })
    expect(refused.message).toContain("free course drafts are used up")
    expect(yield* authorize()).toBe("free")
  })

  free("stops for everyone once the month's total is given, whoever used it, and starts over", function* () {
    yield* atNoon
    yield* given({ learnerId: bob, tokens: { input: 5000, output: 1000 } })
    const refused = yield* Effect.flip(authorize())
    expect(refused).toMatchObject({ _tag: "NotEntitled" })
    expect(refused.message).toContain("isn't part of this plan")
    // Deleting the account that used it doesn't give it back.
    yield* BillingRepo.use((repo) => repo.forget(bob))
    expect(yield* Effect.flip(authorize())).toMatchObject({ _tag: "NotEntitled" })
    yield* TestClock.adjust("12 days")
    expect(yield* authorize()).toBe("free")
  })

  free("a paid plan runs on its own budget, and one whose payment failed gets nothing free", function* () {
    yield* onPro
    expect(yield* authorize()).toBe("platform")
    yield* record()
    expect(yield* Effect.flip(authorize())).toMatchObject({ _tag: "BudgetExhausted" })
    expect(yield* BillingRepo.use((repo) => Effect.flatMap(monthKey, repo.freeSpend))).toBe(0)
    yield* subscribe(subscription("past_due"))
    expect(yield* Effect.flip(authorize())).toMatchObject({ _tag: "NotEntitled", status: "past_due" })
  })

  free("the plan says who pays for the next turn", function* () {
    yield* atNoon
    const pays = (key = noByoKey) =>
      SpendGovernance.use((governance) => Effect.map(governance.plan(ada, key), (plan) => plan.pays))
    expect(yield* pays()).toBe("free")
    expect(yield* pays(byoKey)).toBe("byo")
    expect(yield* pays({ _tag: "Rejected", problem: "expired" })).toBe(null)
    yield* given({ tokens: { input: 5000, output: 0 } })
    expect(yield* pays()).toBe(null)
    yield* subscribe(subscription("active"))
    yield* TestClock.adjust("12 days")
    expect(yield* pays()).toBe("platform")
  })

  const allowance = (env: Record<string, string>) =>
    FreeUse.pipe(
      Effect.provide(freeUseFromConfig.pipe(Layer.provide(ConfigProvider.layer(ConfigProvider.fromUnknown(env)))))
    )
  it.effect("is ten cents each and twenty dollars a month, and nothing without a key of ours", () =>
    Effect.gen(function* () {
      const nothing = { lessonMicroCents: 0, drafts: 0, monthMicroCents: 0 }
      const ANTHROPIC_API_KEY = "sk-ant-test"
      expect(yield* allowance({ ANTHROPIC_API_KEY })).toEqual({
        lessonMicroCents: 10_000_000,
        drafts: 10,
        monthMicroCents: 2_000_000_000
      })
      expect(yield* allowance({})).toEqual(nothing)
      expect(yield* allowance({ ANTHROPIC_API_KEY, BILLING_FREE_CENTS: "0" })).toEqual(nothing)
    })
  )
})

describe("SpendGovernance with the learner's own key", () => {
  test("never touches the platform's budget, and runs even when that is spent", function* () {
    yield* onPro
    yield* record()
    const spent = yield* ledger
    expect(yield* authorize(byoKey)).toBe("byo")
    const after = yield* record({ payer: "byo", model: "claude-opus-5-5", tokens: { input: 90_000, output: 9000 } })
    expect(after).toMatchObject({ usedMicroCents: CALL, byoActive: true })
    expect(yield* ledger).toEqual(spent)
  })

  test("needs no plan", function* () {
    yield* atNoon
    expect(yield* authorize(byoKey, bob)).toBe("byo")
  })

  it.effect("a refused key stops the call, and a paid plan with budget left never stands in for it", () =>
    Effect.gen(function* () {
      yield* onPro
      for (const problem of ByoKeyProblem.literals) {
        const error = yield* Effect.flip(authorize({ _tag: "Rejected", problem }))
        expect(error).toMatchObject({ _tag: "ByoKeyRejected", problem })
        expect(error.message).toContain("Nothing was sent with any other key")
      }
      expect(yield* SpendGovernance.use((governance) => governance.snapshot(ada, noByoKey))).toMatchObject({
        usedMicroCents: 0
      })
    }).pipe(Effect.provide(governed(10 * CALL)))
  )
})

describe("the plan a learner sees", () => {
  test("is free until they subscribe, and shows no Stripe id", function* () {
    yield* atNoon
    const plan = SpendGovernance.use((governance) => governance.plan(ada, noByoKey))
    expect(yield* plan).toMatchObject({
      plan: "free",
      status: null,
      manageable: false,
      spend: { capMicroCents: 0, percentUsed: 0, warningAt80: false, exhausted: false }
    })
    yield* subscribe(subscription("active", { cancelAtPeriodEnd: true }))
    const pro = yield* plan
    expect(pro).toMatchObject({ plan: "pro", status: "active", cancelAtPeriodEnd: true, manageable: true })
    expect(JSON.stringify(pro)).not.toMatch(/cus_|sub_/u)
    yield* subscribe(subscription("past_due"))
    expect(yield* plan).toMatchObject({ plan: "pro", status: "past_due", spend: { capMicroCents: 0 } })
    yield* subscribe(subscription("canceled"))
    expect(yield* plan).toMatchObject({ plan: "free", status: "canceled", manageable: true })
  })

  test("is gone once the account is, and an old event can't bring it back", function* () {
    yield* onPro
    yield* record()
    const repo = yield* BillingRepo
    yield* repo.forget(ada)
    expect(yield* repo.subscriptionOf(ada)).toEqual(Option.none())
    expect(yield* repo.monthSpend(ada, yield* monthKey)).toBe(0)
    expect(yield* subscribe(subscription("active"))).toBe(false)
    expect(yield* repo.subscriptionOf(ada)).toEqual(Option.none())
  })
})
