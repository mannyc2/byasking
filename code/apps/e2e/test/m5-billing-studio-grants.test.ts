import { DateTime, Effect, Option, Redacted } from "effect"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import type { AgentStreamEvent } from "@tutor/agent"
import { BillingRepo, MonthKey, signPayload, verifyExport } from "@tutor/billing"
import { MENO_SOURCE } from "../../../packages/course/test/meno.ts"
import type { LearnerId } from "@tutor/domain"
import { makeStack, ORIGIN, PLATFORM_KEY, type Stack, STRIPE_PAGE, STRIPE_WEBHOOK_SECRET } from "../src/harness.ts"
import { agentOf, ev } from "./support/agent.ts"
import { sseEvents } from "./support/sse.ts"

const OWN_KEY = "sk-ant-api03-adas-own-key-0123456789abcdefWXYZ"
const REVOKED_KEY = "sk-ant-api03-adas-revoked-key-0123456789abcdefRVKD"
const COURSE = {
  courseId: "logic",
  title: "Logic",
  skills: [{ id: "tables", name: "Truth tables", prerequisites: [] }]
}
const MONTH = MonthKey.make("2026-12")

/** The stage's own call, which draws nothing; every other call is the tutor's reply. */
const isStage = (call: { readonly body: string }) => call.body.includes("You draw the stage")
const model = (call: { readonly body: string }) =>
  isStage(call) ? [{ type: "text" as const, text: "null" }] : [{ type: "text" as const, text: "What is a truth?" }]
/** Each reply costs 40.01% of a one-cent budget on Haiku: 10 tokens in at 10µ¢, 8,000 out at 50µ¢. */
const usage = (call: { readonly body: string }) =>
  isStage(call) ? { input: 0, output: 0 } : { input: 10, output: 8_000 }

const turnOf = (stack: Stack) => async (who: "ada" | "bob") => {
  const res = await stack.page(who, "/api/agent/turn", {
    method: "POST",
    body: { courseId: "logic", message: "Where do I start?" }
  })
  expect(res.status).toBe(200)
  return sseEvents(String(res.json))
}
const noticesIn = (events: ReadonlyArray<AgentStreamEvent>) =>
  events.flatMap((event) => (event._tag === "SpendNotice" ? [`${event.level} ${event.percentUsed}`] : []))

/** What billing holds about the learner this month. */
const billingOf = (learnerId: LearnerId) =>
  Effect.gen(function* () {
    const repo = yield* BillingRepo
    return {
      subscription: Option.isSome(yield* repo.subscriptionOf(learnerId)),
      usage: (yield* repo.monthUsage(learnerId, MONTH)).length,
      attestation: Option.isSome(yield* repo.attestationOf(learnerId))
    }
  })

describe("M5: the free lesson", () => {
  it("teaches a learner who pays nothing on our key until it's used, says so, and leaves the next learner theirs", async () => {
    // A cent, which three of these replies pass.
    const stack = await makeStack({ model, usage, env: { BILLING_FREE_CENTS: "1" } })
    try {
      const turn = turnOf(stack)
      const pays = async (who: "ada" | "bob") => (await stack.page(who, "/api/billing/plan")).json
      for (const who of ["ada", "bob"] as const) {
        const course = { eventId: ev(1), ...COURSE }
        expect((await stack.page(who, "/api/courses", { method: "POST", body: course })).status).toBe(200)
        expect(await pays(who)).toMatchObject({ plan: "free", pays: "free" })
      }
      for (const _ of [1, 2, 3]) {
        const events = await turn("ada")
        expect(events.at(-1)?._tag).toBe("Done")
        expect(noticesIn(events)).toEqual([])
      }
      expect(stack.outside.model.every((call) => call.key === PLATFORM_KEY)).toBe(true)
      const calls = stack.outside.model.length
      expect(await turn("ada")).toMatchObject([
        { _tag: "Failed", error: "NotEntitled", message: /free lesson is used up/ }
      ])
      expect(stack.outside.model).toHaveLength(calls)
      expect(await pays("ada")).toMatchObject({ pays: null })
      expect((await turn("bob")).at(-1)?._tag).toBe("Done")
    } finally {
      await stack.dispose()
    }
  })
})

/**
 * M5, billing, with nothing given away: a learner on the free plan is told what to do instead of being lent our key; Stripe's checkout and its
 * signed webhook put them on Pro; hosted turns run on our key under the month's budget, warned at 80% and stopped at
 * 100%; their own key, once set, is the only one used, even when it is refused; the export holds no secret; and the
 * account's deletion takes their billing with it.
 */
describe("M5: billing, from the free plan to a deleted account", () => {
  let stack: Stack
  let learnerId = "" as LearnerId
  let turn: ReturnType<typeof turnOf>
  /** Delivers an event as Stripe does: signed at the stack's now, with no cookie. */
  const deliver = async (event: object, signature?: string) => {
    const raw = JSON.stringify(event)
    const at = Math.floor((await stack.now()) / 1000)
    const signed =
      signature ??
      (await stack.run(signPayload(Redacted.make(STRIPE_WEBHOOK_SECRET), at, new TextEncoder().encode(raw))))
    const res = await stack.call("/api/billing/webhook", {
      method: "POST",
      headers: { "stripe-signature": signed, "content-type": "application/json" },
      body: raw
    })
    return { status: res.status, json: await res.json() }
  }
  const paid = async (id: string) => ({
    id,
    type: "customer.subscription.updated",
    created: Math.floor((await stack.now()) / 1000),
    data: {
      object: {
        id: "sub_ada",
        customer: "cus_ada",
        status: "active",
        items: { data: [{ current_period_end: Math.floor((await stack.now()) / 1000) + 30 * 86_400 }] },
        metadata: { learner_id: learnerId }
      }
    }
  })

  beforeAll(async () => {
    stack = await makeStack({ model, usage, env: { BILLING_PRO_CAP_CENTS: "1", BILLING_FREE_CENTS: "0" } })
    turn = turnOf(stack)
    ;({ learnerId } = await stack.learnerFor("ada"))
    const agent = agentOf(stack)
    await agent.ok((await agent.connect("ada")).access_token, "create_course", { eventId: ev(1), ...COURSE })
  })
  afterAll(() => stack.dispose())

  it("starts free, and a turn without a key of the learner's own asks for one instead of lending ours", async () => {
    const plan = await stack.page("ada", "/api/billing/plan")
    expect(plan.json).toMatchObject({ plan: "free", status: null, spend: { byoActive: false } })
    const events = await turn("ada")
    expect(events.map((e) => e._tag)).toEqual(["Failed"])
    expect(events[0]).toMatchObject({ error: "NotEntitled" })
    expect(events[0]?._tag === "Failed" && events[0].message).toMatch(/Pro|key/)
    expect(stack.outside.model).toHaveLength(0)
  })

  it("checks out with Stripe, and goes Pro on Stripe's signed word alone", async () => {
    const age = await stack.page("ada", "/api/account/age-gate", {
      method: "POST",
      body: { birthYear: 1990, birthMonth: 1, countryCode: "US" }
    })
    expect(age.status).toBe(200)
    const checkout = await stack.page("ada", "/api/billing/checkout", { method: "POST" })
    expect(checkout).toMatchObject({ status: 200, json: { url: STRIPE_PAGE } })
    expect(stack.outside.stripe.map(({ path }) => path)).toEqual(["/v1/checkout/sessions"])
    const [asked] = stack.outside.stripe
    expect(asked?.form.get("client_reference_id")).toBe(learnerId)
    expect(asked?.form.get("line_items[0][price]")).toBe("price_e2e_pro")
    expect(asked?.form.get("success_url")).toBe(`${ORIGIN}/settings?tab=key`)
    expect([...(asked?.form.values() ?? [])].join(" ")).not.toContain("ada@example.com")

    // A forged event changes nothing; Stripe's own does.
    expect((await deliver(await paid("evt_forged"), "t=1,v1=00")).status).toBe(400)
    expect((await stack.page("ada", "/api/billing/plan")).json).toMatchObject({ plan: "free" })
    expect(await deliver(await paid("evt_paid"))).toEqual({ status: 200, json: { received: true, result: "applied" } })
    expect((await deliver(await paid("evt_paid"))).json).toMatchObject({ received: true })
    expect((await stack.page("ada", "/api/billing/plan")).json).toMatchObject({
      plan: "pro",
      status: "active",
      spend: { usedMicroCents: 0, capMicroCents: 1_000_000, percentUsed: 0 }
    })
  })

  it("runs hosted turns on our key under the month's budget: warned at 80%, stopped at 100%", async () => {
    const first = await turn("ada")
    expect(first.at(-1)?._tag).toBe("Done")
    expect(noticesIn(first)).toEqual([])
    expect(stack.outside.model.length).toBeGreaterThan(0)
    expect(stack.outside.model.every((call) => call.key === PLATFORM_KEY)).toBe(true)

    const second = await turn("ada")
    expect(second.at(-1)?._tag).toBe("Done")
    expect(noticesIn(second)).toEqual(["warning 80"])

    const third = await turn("ada")
    expect(noticesIn(third)).toEqual(["exhausted 100"])

    // The next is stopped before it reaches the model.
    const calls = stack.outside.model.length
    const stopped = await turn("ada")
    expect(stopped.map((e) => e._tag)).toEqual(["SpendNotice", "Failed"])
    expect(stopped.at(-1)).toMatchObject({ error: "BudgetExhausted" })
    expect(stack.outside.model).toHaveLength(calls)

    const spent = await stack.page("ada", "/api/billing/usage")
    expect((spent.json as any).spend).toMatchObject({ usedMicroCents: 1_200_300, percentUsed: 120, exhausted: true })
    expect((spent.json as any).sources).toContainEqual(
      expect.objectContaining({ source: "chat", calls: 3, outputTokens: 24_000 })
    )
  })

  it("uses the learner's own key alone once it is set, and never ours, even when theirs is refused", async () => {
    expect((await stack.page("ada", "/api/keys/anthropic", { method: "PUT", body: { key: OWN_KEY } })).status).toBe(200)
    const before = stack.outside.model.length
    const own = await turn("ada")
    expect(own.at(-1)?._tag).toBe("Done")
    // Their key pays, so nothing is counted against the budget and nothing is said about it.
    expect(noticesIn(own)).toEqual([])
    const theirs = stack.outside.model.slice(before)
    expect(theirs.length).toBeGreaterThan(0)
    expect(theirs.every((call) => call.key === OWN_KEY)).toBe(true)

    expect((await stack.page("ada", "/api/keys/anthropic", { method: "PUT", body: { key: REVOKED_KEY } })).status).toBe(
      200
    )
    const sent = stack.outside.model.length
    const refused = await turn("ada")
    expect(refused.at(-1)?._tag).toBe("Failed")
    expect(stack.outside.model.slice(sent).map((call) => call.key)).toEqual([REVOKED_KEY])
    expect(stack.outside.model.slice(before).some((call) => call.key === PLATFORM_KEY)).toBe(false)
    expect(((await stack.page("ada", "/api/billing/usage")).json as any).spend.usedMicroCents).toBe(1_200_300)
  })

  it("exports everything about the learner after a fresh sign-in, signed, with no secret in it", async () => {
    await stack.advance("11 minutes")
    const stale = await stack.page("ada", "/api/account/export.json")
    expect(stale).toMatchObject({ status: 403, json: { _tag: "StepUpRequired", reason: "manage" } })
    await stack.signIn("ada")
    const res = await stack.call("/api/account/export.json", {
      headers: { cookie: "test_session=ada", origin: ORIGIN, "sec-fetch-site": "same-origin" }
    })
    expect(res.status).toBe(200)
    expect(res.headers.get("cache-control")).toBe("private, no-store")
    const raw = await res.text()
    expect(JSON.parse(raw)).toMatchObject({
      schemaVersion: "tutor-export-v3",
      sections: { learnerId, courses: [{ courseId: "logic" }], billing: { plan: { plan: "pro" } } }
    })
    expect(await stack.run(verifyExport(raw))).toBe(true)
    for (const secret of [OWN_KEY, REVOKED_KEY, PLATFORM_KEY, STRIPE_WEBHOOK_SECRET, "sk-ant-", "sk_test_", "whsec_"]) {
      expect(raw).not.toContain(secret)
    }
  })

  it("deletes the account a week on, and its billing with it, so a late Stripe event writes nothing back", async () => {
    // Two sources spent: the tutor's own replies, and the drawing asked for after each.
    expect(await stack.run(billingOf(learnerId))).toEqual({ subscription: true, usage: 2, attestation: true })
    const asked = await stack.page("ada", "/api/account/delete", { method: "POST" })
    expect(asked).toMatchObject({ status: 200, json: { status: "deleting" } })
    await stack.advance("7 days")
    await stack.advance("1 hour")
    const runs = await stack.sweep()
    expect(runs.map((run) => run.report.outcome)).toEqual(["deleted"])
    expect(runs[0]?.steps.every((step) => step.outcome === "ran")).toBe(true)
    expect(await stack.run(billingOf(learnerId))).toEqual({ subscription: false, usage: 0, attestation: false })

    expect((await deliver(await paid("evt_late"))).json).toEqual({ received: true, result: "ignored" })
    expect(await stack.run(billingOf(learnerId))).toEqual({ subscription: false, usage: 0, attestation: false })
  })
})

/** M5, grants: an agent let in by the consent page is listed for the learner, and revoked by them alone. */
describe("M5: connected agents in Settings", () => {
  let stack: Stack
  let agent: ReturnType<typeof agentOf>
  beforeAll(async () => {
    stack = await makeStack()
    agent = agentOf(stack)
  })
  afterAll(() => stack.dispose())

  it("lists the grant with where it reaches and when it was last used, and revokes it for its learner alone", async () => {
    const { access_token, clientId, refresh_token } = await agent.connect("ada", "tutor:read")
    const listed = await stack.page("ada", "/api/grants")
    expect(listed.headers.get("cache-control")).toBe("no-store")
    expect(listed.json).toEqual({
      grants: [
        { grantId: expect.any(String), agent: "claude_ai", host: "claude.ai", scopes: ["tutor:read"], lastUsedAt: null }
      ]
    })
    const { grantId } = (listed.json as any).grants[0]
    expect((await stack.page("bob", "/api/grants")).json).toEqual({ grants: [] })

    await agent.ok(access_token, "list_courses")
    const used = (await stack.page("ada", "/api/grants")).json as any
    expect(used.grants[0].lastUsedAt).toBe(DateTime.formatIso(DateTime.makeUnsafe(await stack.now())))

    // Bob can't tell Ada's grant from one that isn't there, and it goes on working.
    expect(await stack.page("bob", `/api/grants/${grantId}`, { method: "DELETE" })).toMatchObject({
      status: 404,
      json: { _tag: "UnknownGrant" }
    })
    expect((await agent.rpc(access_token, "tools/list")).status).toBe(200)

    expect((await stack.page("ada", `/api/grants/${grantId}`, { method: "DELETE" })).status).toBe(204)
    expect((await stack.page("ada", "/api/grants")).json).toEqual({ grants: [] })
    expect((await agent.rpc(access_token, "tools/list")).status).toBe(401)
    expect((await agent.refreshing(clientId, refresh_token)).status).toBe(400)
    expect((await stack.page("ada", `/api/grants/${grantId}`, { method: "DELETE" })).status).toBe(404)
  })
})

/** M5, the studio: the owner edits a course's map and texts from their own pages, and an upload is taken in. */
describe("M5: the course studio", () => {
  let stack: Stack
  beforeAll(async () => {
    stack = await makeStack()
    const agent = agentOf(stack)
    await agent.ok((await agent.connect("ada")).access_token, "create_course", { eventId: ev(1), ...COURSE })
  })
  afterAll(() => stack.dispose())

  it("edits the skill map, and refuses an edit to a map that has moved on", async () => {
    const rename = { _tag: "RenameSkill", skillId: "tables", name: "Tables of truth" }
    const edited = await stack.page("ada", "/api/courses/logic/skills", {
      method: "POST",
      body: { eventId: ev(2), expectedVersion: 1, edit: rename }
    })
    expect(edited).toMatchObject({ status: 200, json: { courseId: "logic", version: 2 } })
    expect((edited.json as any).skills).toEqual([{ id: "tables", name: "Tables of truth", prerequisites: [] }])
    const stale = await stack.page("ada", "/api/courses/logic/skills", {
      method: "POST",
      body: { eventId: ev(3), expectedVersion: 1, edit: { ...rename, name: "Truth tables" } }
    })
    expect(stale).toMatchObject({ status: 409, json: { _tag: "VersionConflict" } })
  })

  it("adds the Meno, and checks a beat's citations against it", async () => {
    const { includeOriginal: _, originalText: __, ...meno } = MENO_SOURCE
    const added = await stack.page("ada", "/api/courses/logic/sources", { method: "POST", body: meno })
    expect(added).toMatchObject({ status: 200, json: { reused: false, source: { title: "Meno" } } })

    const check = (text: string) =>
      stack.page("ada", "/api/courses/logic/beats/check", { method: "POST", body: { text } })
    const faithful = await check("Socrates: “And now I know not what virtue is” [[Meno 80d]].")
    expect(faithful).toEqual({ status: 200, headers: expect.anything(), json: { refs: ["Meno 80d"] } })
    const made = "All learning is remembering what the soul forgot at birth"
    const misquoted = await check(`Socrates: “${made}” [[Meno 81d]].`)
    expect(misquoted).toMatchObject({ status: 422, json: { problems: [{ kind: "misquoted", written: made }] } })
    expect((await stack.page("ada", "/api/courses/logic/beats")).json).toEqual({ beats: [] })
  })

  it("keeps an upload too large to paste, and the ingest workflow takes it in", async () => {
    const query = new URLSearchParams({ title: "Notes", licence: "Mine", referenceScheme: "heading" })
    const text = "# Truth\n\nA table lists every way the parts can be true.\n\n# Falsity\n\nAnd every way they can't."
    const res = await stack.call(`/api/courses/logic/sources/upload?${query}`, {
      method: "POST",
      headers: {
        cookie: "test_session=ada",
        origin: ORIGIN,
        "sec-fetch-site": "same-origin",
        "content-type": "text/plain"
      },
      body: text
    })
    expect(res.status).toBe(202)
    const { instanceId, uploadKey } = await res.json<{ instanceId: string; uploadKey: string }>()
    expect(stack.outside.uploads.has(uploadKey)).toBe(true)
    expect(stack.outside.ingests.map((started) => started.instanceId)).toEqual([instanceId])

    const [report] = await stack.ingest()
    expect(report).toMatchObject({ instanceId, outcome: "ready", refusal: null })
    expect(report?.passages).toBeGreaterThan(0)
    expect(stack.outside.uploads.has(uploadKey)).toBe(false)
    const sources = (await stack.page("ada", "/api/courses/logic/sources")).json as any
    expect(sources.sources.map((source: any) => source.title).toSorted()).toEqual(["Meno", "Notes"])
    const found = (await stack.page("ada", "/api/courses/logic/corpus/search?query=every%20way")).json as any
    expect(found.passages[0]).toMatchObject({ title: "Notes" })

    // Bob's upload to Ada's course is refused before a byte is kept.
    const theirs = await stack.call(`/api/courses/logic/sources/upload?${query}`, {
      method: "POST",
      headers: { cookie: "test_session=bob", origin: ORIGIN, "sec-fetch-site": "same-origin" },
      body: "# Mine now"
    })
    expect(theirs.status).toBe(404)
    expect(stack.outside.uploads.size).toBe(0)
  })
})
