import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { Effect, Redacted } from "effect"
import { signPayload, SpendGovernance, verifyExport } from "@tutor/billing"
import { ev } from "./support/agent.ts"
import { appForTest, ORIGIN, type TestAppOptions } from "./support/harness.ts"

/** 2026-12-20T12:00:00Z in seconds, as Stripe counts them. */
const NOON = 1_797_768_000
const KEY = `sk-ant-api03-${"k".repeat(80)}TAIL`
const WEBHOOK_SECRET = "whsec_test_0123456789abcdef"
const STRIPE_ENV = {
  STRIPE_SECRET_KEY: "sk_test_0123456789abcdef",
  STRIPE_WEBHOOK_SECRET: WEBHOOK_SECRET,
  STRIPE_PRO_PRICE_ID: "price_pro"
}
const PLAN = "/api/billing/plan"
const CHECKOUT = "/api/billing/checkout"
const PORTAL = "/api/billing/portal"
const AGE_GATE = "/api/account/age-gate"
const EXPORT = "/api/account/export.json"
const WEBHOOK = "/api/billing/webhook"

beforeEach(() => void vi.useFakeTimers({ toFake: ["Date"], now: NOON * 1000 }))
afterEach(() => void vi.useRealTimers())

const start = (options: TestAppOptions = {}) => {
  const app = appForTest({ env: STRIPE_ENV, ...options })
  const post = (path: string, body?: unknown, user = "ada") => app.page(path, { method: "POST", body, user })
  /** Delivers an event the way Stripe does: signed, from nowhere in particular, with no cookie. */
  const deliver = async (event: object, signature?: string) => {
    const body = JSON.stringify(event)
    const signed = signPayload(Redacted.make(WEBHOOK_SECRET), NOON, new TextEncoder().encode(body))
    const headers = { "stripe-signature": signature ?? (await app.runtime.runPromise(signed)) }
    return app.ask(WEBHOOK, { method: "POST", body, headers })
  }
  /** Stripe saying that Ada pays, as it does once a checkout goes through. */
  const paid = async (id = "evt_1") => ({
    id,
    type: "customer.subscription.updated",
    created: NOON,
    data: {
      object: {
        id: "sub_1",
        customer: "cus_ada",
        status: "active",
        items: { data: [{ current_period_end: NOON + 86_400 }] },
        metadata: { learner_id: (await app.learnerFor("ada")).learnerId }
      }
    }
  })
  return { ...app, deliver, paid, post }
}

describe("who may call", () => {
  it("only the signed-in learner, from the tutor's own pages", async () => {
    const { ask, page } = start()
    const calls = [
      ["GET", PLAN],
      ["GET", "/api/billing/usage"],
      ["POST", CHECKOUT],
      ["POST", PORTAL],
      ["POST", AGE_GATE],
      ["GET", EXPORT]
    ] as const
    for (const [method, path] of calls) {
      expect((await page(path, { method, user: null })).status, path).toBe(401)
      const elsewhere = { origin: "https://evil.test", "sec-fetch-site": "cross-site" }
      const crossed = await page(path, { method, headers: elsewhere })
      expect(crossed, path).toMatchObject({ status: 403, json: { _tag: "CrossOrigin" } })
    }
    // A change that doesn't say where it came from is refused as well.
    for (const path of [CHECKOUT, PORTAL, AGE_GATE]) {
      const unsaid = await ask(path, { method: "POST", headers: { cookie: "test_session=ada" } })
      expect(unsaid.status, path).toBe(403)
    }
  })
})

describe("GET /api/billing/plan", () => {
  it("is free at first, and paid once Stripe says so", async () => {
    const { deliver, page, paid } = start()
    const before = await page(PLAN)
    expect(before.status).toBe(200)
    expect(before.headers.get("cache-control")).toBe("no-store")
    expect(before.json).toMatchObject({ plan: "free", status: null, manageable: false, spend: { byoActive: false } })
    expect((await deliver(await paid())).json).toEqual({ received: true, result: "applied" })
    const after = await page(PLAN)
    expect(after.json).toMatchObject({
      plan: "pro",
      status: "active",
      currentPeriodEnd: "2026-12-21T12:00:00.000Z",
      period: { monthKey: "2026-12", endsAt: "2027-01-01T00:00:00.000Z" },
      spend: { usedMicroCents: 0, capMicroCents: 500_000_000, percentUsed: 0 }
    })
    expect(after.raw).not.toMatch(/cus_|sub_1/u)
    expect((await page(PLAN, { user: "bob" })).json.plan).toBe("free")
  })

  it("says when the learner's own key runs the tutor, and shows none of it", async () => {
    const { page } = start()
    expect((await page("/api/keys/anthropic", { method: "PUT", body: { key: KEY } })).status).toBe(200)
    const { json, raw } = await page(PLAN)
    expect(json.spend.byoActive).toBe(true)
    expect(raw).not.toContain("TAIL")
  })
})

describe("GET /api/billing/usage", () => {
  it("breaks the month down by what spent it", async () => {
    const { deliver, learnerFor, page, paid, runtime } = start()
    await deliver(await paid())
    const { learnerId } = await learnerFor("ada")
    const spend = (source: "chat" | "grader" | "beat_writer", input: number) =>
      SpendGovernance.use((governance) =>
        governance.record({
          learnerId,
          payer: "platform",
          source,
          model: "claude-haiku-5-5",
          tokens: { input, output: 0 }
        })
      )
    await runtime.runPromise(Effect.all([spend("chat", 3000), spend("grader", 2000), spend("beat_writer", 1000)]))
    const { json } = await page("/api/billing/usage")
    expect(json.sources).toEqual([
      { source: "chat", calls: 1, inputTokens: 3000, outputTokens: 0, microCents: 30_000 },
      { source: "grader", calls: 1, inputTokens: 2000, outputTokens: 0, microCents: 20_000 },
      { source: "beat_writer", calls: 1, inputTokens: 1000, outputTokens: 0, microCents: 10_000 },
      { source: "narration", calls: 0, inputTokens: 0, outputTokens: 0, microCents: 0 },
      { source: "course_draft", calls: 0, inputTokens: 0, outputTokens: 0, microCents: 0 }
    ])
    expect(json.spend.usedMicroCents).toBe(60_000)
  })
})

describe("POST /api/billing/checkout and /portal", () => {
  it("sends the learner to Stripe and back to their settings", async () => {
    const { learnerFor, post, stripe } = start()
    const { learnerId } = await learnerFor("ada")
    expect(await post(CHECKOUT)).toMatchObject({
      status: 200,
      json: { url: "https://checkout.stripe.com/c/pay/cs_1" }
    })
    const form = new URLSearchParams(stripe[0]?.body)
    expect(form.get("client_reference_id")).toBe(learnerId)
    expect(form.get("success_url")).toBe(`${ORIGIN}/settings?tab=key`)
    expect(stripe[0]?.body).not.toContain("ada%40")
  })

  it("never starts a second plan, and opens the portal only for a plan there is", async () => {
    const { deliver, paid, post, stripe } = start()
    expect(await post(PORTAL)).toMatchObject({ status: 409, json: { _tag: "NoSubscription" } })
    await deliver(await paid())
    expect(await post(CHECKOUT)).toMatchObject({ status: 409, json: { _tag: "AlreadySubscribed" } })
    expect(stripe).toEqual([])
    expect((await post(PORTAL)).status).toBe(200)
    expect(new URLSearchParams(stripe[0]?.body).get("customer")).toBe("cus_ada")
  })

  it("doesn't sell to a child whose parent hasn't agreed", async () => {
    const { post, stripe } = start()
    await post(AGE_GATE, { birthYear: 2016, birthMonth: 1, countryCode: "US" })
    expect(await post(CHECKOUT)).toMatchObject({ status: 403, json: { _tag: "ParentalConsentNeeded" } })
    expect(stripe).toEqual([])
  })

  it("says so when Stripe refuses or there is no Stripe, in our words and not theirs", async () => {
    const broken = start({
      stripe: () => Response.json({ error: { message: "No such price: price_pro" } }, { status: 400 })
    })
    const refused = await broken.post(CHECKOUT)
    expect(refused).toMatchObject({ status: 502, json: { _tag: "PaymentPageFailed", page: "checkout" } })
    expect(refused.raw).not.toContain("price_pro")
    const unsold = start({ env: {} })
    expect(await unsold.post(CHECKOUT)).toMatchObject({ status: 503, json: { _tag: "BillingUnavailable" } })
    expect(unsold.stripe).toEqual([])
  })
})

describe("POST /api/billing/webhook", () => {
  it("needs no cookie but a true signature, and applies an event once", async () => {
    const { ask, deliver, page, paid, post } = start()
    const event = await paid()
    expect(await deliver(event, `t=${NOON},v1=${"00".repeat(32)}`)).toMatchObject({
      status: 400,
      json: { error: "WebhookRejected" }
    })
    expect((await ask(WEBHOOK, { method: "POST", body: "{}" })).status).toBe(400)
    // Being signed in is no substitute for the signature.
    expect((await post(WEBHOOK, event)).status).toBe(400)
    expect((await page(PLAN)).json.plan).toBe("free")

    expect((await deliver(event)).json.result).toBe("applied")
    expect((await deliver(event)).json.result).toBe("duplicate")
  })

  it("refuses an event sent again after five minutes", async () => {
    const { deliver, page, paid } = start()
    vi.setSystemTime((NOON + 301) * 1000)
    expect((await deliver(await paid())).status).toBe(400)
    expect((await page(PLAN)).json.plan).toBe("free")
  })

  it("stops reading a body far larger than any event", async () => {
    const headers = { "stripe-signature": `t=${NOON},v1=00` }
    const sent = await start().ask(WEBHOOK, { method: "POST", body: "x".repeat(1_100_000), headers })
    expect(sent.status).toBe(413)
  })
})

describe("POST /api/account/age-gate", () => {
  it("answers for the learner's country and echoes none of what they typed", async () => {
    const { post } = start()
    const child = await post(AGE_GATE, { birthYear: 2012, birthMonth: 3, countryCode: "FR" })
    expect(child.json).toEqual({
      decision: { _tag: "ParentalConsentRequired", countryCode: "FR", consentAge: 15 },
      decidedAt: "2026-12-20T12:00:00.000Z"
    })
    expect(child.raw).not.toContain("2012")
    // Another year typed straight after changes nothing.
    expect((await post(AGE_GATE, { birthYear: 1990, birthMonth: 3, countryCode: "FR" })).json).toEqual(child.json)
    const allowed = await post(AGE_GATE, { birthYear: 2012, birthMonth: 3, countryCode: "US" }, "bob")
    expect(allowed.json.decision).toEqual({ _tag: "Allowed", countryCode: "US", consentAge: 13 })
  })

  it("takes only a birth month and a country, and repeats nothing it couldn't read", async () => {
    const { post } = start()
    for (const body of [{}, { birthYear: 2012, birthMonth: 13, countryCode: "US" }, { birthYear: 2012 }, `"x"`]) {
      const refused = await post(AGE_GATE, body)
      expect(refused.status, JSON.stringify(body)).toBe(422)
      expect(refused.raw).not.toContain("2012")
    }
  })
})

describe("GET /api/account/export.json", () => {
  it("needs a fresh sign-in, and a device that manages the account", async () => {
    const { device, page } = start()
    expect(await page(EXPORT, { stale: true })).toMatchObject({
      status: 403,
      json: { _tag: "StepUpRequired", reason: "manage" }
    })
    const body = { name: "Laptop", scopes: ["tutor:read", "tutor:write"] }
    const { token } = (await page("/api/tokens", { method: "POST", body })).json
    expect(await device(token, EXPORT)).toMatchObject({ status: 403, json: { _tag: "ScopeMissing" } })
  })

  it("downloads everything about the learner, whole, uncached and with no secret", async () => {
    const { learnerFor, page, post, runtime } = start()
    const { learnerId } = await learnerFor("ada")
    await page("/api/keys/anthropic", { method: "PUT", body: { key: KEY } })
    await post("/api/courses", {
      eventId: ev(1),
      courseId: "logic",
      title: "Logic",
      skills: [{ id: "tables", name: "Truth tables", prerequisites: [] }]
    })
    const { json: session } = await post("/api/sessions/start", { eventId: ev(2), courseId: "logic" })
    const drawn = await post("/api/courses/logic/diagrams", {
      eventId: ev(3),
      sessionId: session.sessionId,
      skillId: "tables",
      source: { _tag: "Mermaid", text: "flowchart LR\n  a --> b" }
    })
    const file = await page(EXPORT)
    expect(file.status).toBe(200)
    expect(file.headers.get("content-type")).toContain("application/json")
    expect(file.headers.get("content-disposition")).toBe('attachment; filename="socratic-tutor-export.json"')
    expect(file.headers.get("cache-control")).toBe("private, no-store")
    expect(file.json).toMatchObject({
      schemaVersion: "tutor-export-v3",
      exportedAt: "2026-12-20T12:00:00.000Z",
      sections: {
        learnerId,
        courses: [{ courseId: "logic", title: "Logic" }],
        diagrams: [{ diagramId: drawn.json.diagramId }],
        preferences: { timeZone: "UTC" },
        billing: { plan: { plan: "free" } }
      }
    })
    expect(await runtime.runPromise(verifyExport(file.raw))).toBe(true)
    expect(file.raw).not.toContain("sk-ant-")
    expect(file.raw).not.toContain("TAIL")
  })
})
