import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { makeStack, ORIGIN, PLATFORM_KEY, type Stack } from "../src/harness.ts"
import { agentOf, ev } from "./support/agent.ts"
import { sseEvents } from "./support/sse.ts"

const OWN_KEY = "sk-ant-api03-adas-own-key-0123456789abcdefWXYZ"
const SAME_SITE = { origin: ORIGIN, "sec-fetch-site": "same-origin" }
const FORM = { "content-type": "application/x-www-form-urlencoded" }
const ETHICS = {
  courseId: "ethics",
  title: "Ethics",
  skills: [{ id: "virtue", name: "Virtue", prerequisites: [] }]
}

/**
 * M1: an account from its first serious change to its last. Every change that matters asks for a fresh sign-in; a
 * personal token and a model key come and go; a device signs in by code; a wrong grade is corrected with the original
 * kept; the data comes out; and a deletion, a week on, leaves nothing behind but a tombstone.
 */
const LAPTOP = { name: "Laptop", scopes: ["tutor:read", "tutor:write"] }

describe("M1: the account lifecycle", () => {
  let stack: Stack
  let agent: ReturnType<typeof agentOf>
  let learnerId = ""
  beforeAll(async () => {
    // Nothing is given away here, so a turn without the learner's own key has nobody to pay for it.
    stack = await makeStack({ env: { BILLING_FREE_CENTS: "0" } })
    agent = agentOf(stack)
    ;({ learnerId } = await stack.learnerFor("ada"))
  })
  afterAll(() => stack.dispose())

  it("asks for a fresh sign-in before the account's most serious changes", async () => {
    await stack.advance("11 minutes")
    const blocked = [
      ["POST", "/api/tokens", LAPTOP, "token"],
      ["PUT", "/api/keys/anthropic", { key: OWN_KEY }, "key"],
      ["POST", "/api/account/delete", undefined, "delete"]
    ] as const
    for (const [method, path, body, reason] of blocked) {
      const res = await stack.page("ada", path, { method, body })
      expect(res.status, path).toBe(403)
      expect(res.json).toEqual({ _tag: "StepUpRequired", reason, maxAgeSeconds: 600 })
    }

    // The sign-in page sends a magic link; following it is a new sign-in.
    const form = await stack.call("/sign-in?return_to=%2Fsettings")
    expect(form.status).toBe(200)
    expect(await form.text()).toContain("cf-turnstile")
    const sent = await stack.call("/sign-in", {
      method: "POST",
      headers: { ...FORM, ...SAME_SITE },
      body: new URLSearchParams({ email: "ada@example.com", return_to: "/settings", "cf-turnstile-response": "ok" })
    })
    expect(sent.status).toBe(200)
    expect(stack.outside.links).toEqual([{ email: "ada@example.com", callbackPath: "/settings" }])
    await stack.signIn("ada")
    expect((await stack.page("ada", "/api/tokens", { method: "POST", body: LAPTOP })).status).toBe(201)
  })

  it("mints a personal token that works at /mcp, lists it without its secret, and revokes it", async () => {
    const minted = await agent.personalToken("ada")
    expect(await agent.ok(minted.token, "whoami")).toMatchObject({ learnerId, client: "personal" })

    const listed = await stack.page("ada", "/api/tokens")
    expect(JSON.stringify(listed.json)).not.toContain(minted.token)
    expect((listed.json as any).tokens.map((t: any) => t.tokenId)).toContain(minted.tokenId)

    expect((await stack.page("ada", `/api/tokens/${minted.tokenId}`, { method: "DELETE" })).status).toBe(204)
    expect((await agent.rpc(minted.token, "tools/list")).status).toBe(401)
    expect((await stack.page("ada", `/api/tokens/${minted.tokenId}`, { method: "DELETE" })).status).toBe(404)
  })

  it("keeps the learner's own model key sealed, uses it for hosted turns, and never lends the platform's", async () => {
    expect((await stack.page("ada", "/api/keys/anthropic")).json).toEqual({
      configured: false,
      lastFour: null,
      updatedAt: null
    })
    const saved = await stack.page("ada", "/api/keys/anthropic", { method: "PUT", body: { key: OWN_KEY } })
    expect(saved.status).toBe(200)
    expect(saved.json).toMatchObject({ configured: true, lastFour: "WXYZ" })
    expect(JSON.stringify(saved.json)).not.toContain(OWN_KEY.slice(0, 20))
    const refused = await stack.page("ada", "/api/keys/anthropic", { method: "PUT", body: { key: "sk-live-123" } })
    expect(refused.status).toBe(422)

    const created = await stack.page("ada", "/api/courses", { method: "POST", body: { eventId: ev(1), ...ETHICS } })
    expect(created.status, JSON.stringify(created.json)).toBe(200)
    const turn = () =>
      stack.page("ada", "/api/agent/turn", {
        method: "POST",
        body: { courseId: "ethics", message: "Where do I start?" }
      })

    const first = await turn()
    expect(first.headers.get("content-type")).toContain("text/event-stream")
    const events = sseEvents(String(first.json))
    expect(events.map((e) => e._tag)).toContain("TextDelta")
    expect(events.at(-1)?._tag).toBe("Done")
    // The reply, then the beat the stage draws for it: both on the learner's own key.
    const calls = stack.outside.model.length
    expect(calls).toBeGreaterThanOrEqual(1)
    expect(new Set(stack.outside.model.map((call) => call.key))).toEqual(new Set([OWN_KEY]))

    expect((await stack.page("ada", "/api/keys/anthropic", { method: "DELETE" })).status).toBe(204)
    expect((await stack.page("ada", "/api/keys/anthropic")).json).toMatchObject({ configured: false })
    const keyless = sseEvents(String((await turn()).json))
    expect(keyless.at(-1)?._tag).toBe("Failed")
    // No call reached the model without the learner's key: the platform's own was never lent.
    expect(stack.outside.model).toHaveLength(calls)
    expect(stack.outside.model.some((call) => call.key === PLATFORM_KEY)).toBe(false)
  })

  it("signs a device in by RFC 8628 device code", async () => {
    const issued = await stack.call("/oauth/device/code", { method: "POST", headers: FORM, body: "" })
    expect(issued.status).toBe(200)
    const grant = (await issued.json()) as any
    expect(grant).toMatchObject({ interval: 5, expires_in: 600, verification_uri: `${ORIGIN}/device` })
    expect(grant.user_code).toMatch(/^[B-DF-HJ-NP-TV-XZ]{4}-[B-DF-HJ-NP-TV-XZ]{4}$/)
    const poll = async () =>
      (
        await stack.call("/oauth/device/token", {
          method: "POST",
          headers: FORM,
          body: new URLSearchParams({
            grant_type: "urn:ietf:params:oauth:grant-type:device_code",
            device_code: grant.device_code
          })
        })
      ).json<any>()

    expect(await poll()).toEqual({ error: "authorization_pending" })
    expect(await poll()).toEqual({ error: "slow_down", interval: 10 })
    const device = `/api/devices/${grant.user_code.toLowerCase()}`
    expect((await stack.page("ada", device)).json).toEqual({ scopes: ["tutor:read", "tutor:write"] })
    expect((await stack.page("ada", `${device}/approve`, { method: "POST" })).status).toBe(200)
    await stack.advance("10 seconds")
    const token = await poll()
    expect(token).toMatchObject({ token_type: "Bearer", scope: "tutor:read tutor:write" })
    expect(await agent.ok(token.access_token, "whoami")).toMatchObject({ learnerId, client: "personal" })
    // The code is spent once its token is out.
    expect(await poll()).toEqual({ error: "expired_token" })
  })

  it("corrects a grade on the learner's word, keeping the agent's grade on record, and exports it all", async () => {
    const token = (await agent.personalToken("ada")).token
    const { sessionId } = await agent.ok(token, "start_session", { eventId: ev(2), courseId: "ethics" })
    const graded = {
      eventId: ev(3),
      sessionId,
      skillId: "virtue",
      kind: "practice",
      outcome: "wrong",
      prompted: false,
      hintCount: 0,
      targetLevel: 1
    }
    await agent.ok(token, "record_check", graded)

    const correction = { eventId: ev(4), checkId: ev(3), outcome: "correct", reason: "My answer was right." }
    const corrected = await stack.page("ada", `/api/checks/${ev(3)}/correct`, { method: "POST", body: correction })
    expect(corrected.status, JSON.stringify(corrected.json)).toBe(200)
    expect(corrected.json).toMatchObject({ checkId: ev(4), from: "wrong", to: "correct" })
    const again = await stack.page("ada", `/api/checks/${ev(3)}/correct`, { method: "POST", body: correction })
    expect(again.json).toEqual(corrected.json)

    const history = await agent.ok(token, "get_skill_history", { courseId: "ethics", skillId: "virtue" })
    const byId = Object.fromEntries(history.checks.map((c: any) => [c.checkId, c]))
    expect(byId[ev(3)]).toMatchObject({ outcome: "wrong", voided: true })
    expect(byId[ev(4)]).toMatchObject({ outcome: "correct", voided: false })

    const exported = await stack.page("ada", "/api/export")
    expect(exported.status).toBe(200)
    const tags = (exported.json as any).events.map((r: any) => `${r.event._tag}:${r.event.checkId ?? ""}`)
    expect(tags).toEqual(
      expect.arrayContaining([`CheckRecorded:${ev(3)}`, `CheckVoided:${ev(3)}`, `CheckRecorded:${ev(4)}`])
    )
    expect((exported.json as any).nextAfterSeq).toBeNull()
  })

  it("deletes the account a week after it is asked, in five steps, leaving only a tombstone", async () => {
    const oauth = await agent.connect("ada")
    const personal = (await agent.personalToken("ada")).token
    const asked = await stack.page("ada", "/api/account/delete", { method: "POST" })
    expect(asked.status).toBe(200)
    expect(asked.json).toMatchObject({ status: "deleting" })
    expect(Date.parse((asked.json as any).deleteAfter)).toBe((await stack.now()) + 7 * 86_400_000)

    // Within the grace the hourly sweep leaves it alone, and every way in still works.
    await stack.advance("1 day")
    expect(await stack.sweep()).toEqual([])
    expect((await agent.ok(personal, "list_courses")).courses).toHaveLength(1)
    const renewed = await agent.refresh(oauth.clientId, oauth.refresh_token)
    expect((await agent.ok(renewed.access_token, "list_courses")).courses).toHaveLength(1)

    await stack.advance("6 days")
    await stack.advance("1 hour")
    const runs = await stack.sweep()
    expect(runs).toHaveLength(1)
    const [run] = runs
    expect(run!.steps.map((s) => `${s.name}: ${s.outcome}`)).toEqual([
      "verify grace elapsed: ran",
      "revoke grants and sessions: ran",
      "wipe learner object: ran",
      "forget directory entry: ran",
      "write audit event: ran"
    ])
    expect(run!.report).toMatchObject({ outcome: "deleted", learnerId })
    expect(run!.report.grantsRevoked).toBeGreaterThanOrEqual(1)
    expect(run!.report.sessionsEnded).toBeGreaterThanOrEqual(1)
    expect(run!.report.tablesWiped).toBeGreaterThan(0)
    expect(run!.report.signInRecords).toBeGreaterThanOrEqual(2)

    // Nothing answers for the learner any more: no token, no grant, no directory entry, no sign-in record.
    expect((await agent.rpc(personal, "tools/list")).status).toBe(401)
    expect((await agent.rpc(renewed.access_token, "tools/list")).status).toBe(401)
    const refused = await agent.refreshing(oauth.clientId, renewed.refresh_token)
    expect(refused.status).toBe(400)
    expect(await refused.json()).toMatchObject({ error: "invalid_grant" })
    expect(stack.global.signInRows("ada")).toBe(0)
    const rows = (table: string) =>
      stack.global.sql.prepare(`SELECT count(*) AS n FROM ${table} WHERE learner_id = ?`).get(learnerId)?.n
    expect(rows("learners")).toBe(0)
    expect(rows("learner_alarms")).toBe(0)
    expect(rows("tombstones")).toBe(1)
    // The audit line names the learner by pseudonymous id only.
    const audit = stack.outside.lines.filter((line) => line.includes(learnerId))
    expect(audit.length).toBeGreaterThan(0)
    expect(audit.join("\n")).not.toMatch(/ada@example\.com|user_ada/)

    // A second instance for the same learner finds nothing left to do.
    await stack.advance("1 hour")
    expect(await stack.sweep()).toEqual([])
  })
})
