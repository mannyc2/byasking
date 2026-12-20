import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { makeStack, type Stack } from "../src/harness.ts"
import { agentOf, ev, PROTOCOL } from "./support/agent.ts"

const LOGIC = {
  courseId: "logic",
  title: "Logic",
  skills: [
    { id: "truth-tables", name: "Truth tables", prerequisites: [] },
    { id: "validity", name: "Validity", prerequisites: ["truth-tables"] }
  ]
}

/** One correct, unprompted practice answer on truth tables, aiming at level 1. */
const answer = (eventId: string, sessionId: string) => ({
  eventId,
  sessionId,
  skillId: "truth-tables",
  kind: "practice",
  outcome: "correct",
  prompted: false,
  hintCount: 0,
  targetLevel: 1
})

/**
 * M0: a learner starts a course in Claude Code with a personal token, the reviews it set fall due two days on and the
 * learner's object wakes for them, and the same learner carries on from claude.ai over OAuth, with no check counted
 * twice however often an agent retries.
 */
describe("M0: one course, two agents, over MCP 2026-07-28", () => {
  let stack: Stack
  let agent: ReturnType<typeof agentOf>
  let personal = ""
  let learnerId = ""
  let sessionId = ""
  beforeAll(async () => {
    stack = await makeStack()
    agent = agentOf(stack)
    ;({ learnerId } = await stack.learnerFor("ada"))
  })
  afterAll(() => stack.dispose())

  it("starts the course in Claude Code with a personal token", async () => {
    const minted = await agent.personalToken("ada")
    personal = minted.token
    expect(personal).toMatch(/^stp_/)
    expect(minted.lastFour).toBe(personal.slice(-4))

    const list = await agent.rpc(personal, "tools/list")
    expect(list.status).toBe(200)
    expect(list.headers.get("mcp-session-id")).toBeNull()
    const names: Array<string> = list.json.result.tools.map((t: any) => t.name)
    expect(names).toEqual(expect.arrayContaining(["create_course", "start_session", "record_check", "get_due_reviews"]))
    expect(await agent.ok(personal, "whoami")).toMatchObject({ learnerId, client: "personal", agent: "claude_code" })

    expect(await agent.ok(personal, "create_course", { eventId: ev(1), ...LOGIC })).toMatchObject({ courseId: "logic" })
    const started = await agent.ok(personal, "start_session", { eventId: ev(2), courseId: "logic" })
    expect(started.otherAgent).toBeNull()
    sessionId = started.sessionId

    const recorded = await agent.ok(personal, "record_check", answer(ev(3), sessionId))
    // One correct answer is not a level: the raise still wants a second.
    expect(recorded).toMatchObject({ level: 0, raiseEligible: false, missing: ["1 more correct check"] })
    expect(Date.parse(recorded.dueAt)).toBe((await stack.now()) + 86_400_000)
  })

  it("refuses older protocol versions cleanly, and keeps no session for them", async () => {
    for (const version of ["2025-11-25", "2025-06-18", "2025-03-26"]) {
      const res = await stack.call("/mcp", {
        method: "POST",
        headers: {
          authorization: `Bearer ${personal}`,
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
          "mcp-protocol-version": version
        },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "initialize",
          params: { protocolVersion: version, capabilities: {}, clientInfo: { name: "old", version: "1" } }
        })
      })
      expect(res.status, version).toBe(400)
      expect(res.headers.get("mcp-session-id")).toBeNull()
    }
    // The current version still works with the same token.
    expect((await agent.rpc(personal, "tools/list")).status).toBe(200)
    expect(PROTOCOL).toBe("2026-07-28")
  })

  it("brings the review due two days later, and the learner's alarm sends one reminder for it", async () => {
    const settings = await stack.page("ada", "/api/settings", { method: "PATCH", body: { nudgesEnabled: true } })
    expect(settings.status).toBe(200)
    expect((await agent.ok(personal, "get_due_reviews", { courseId: "logic" })).dueNow).toEqual([])

    await stack.advance("2 days")
    const due = await agent.ok(personal, "get_due_reviews", { courseId: "logic" })
    expect(due.dueNow.map((r: any) => r.skillId)).toEqual(["truth-tables"])

    expect(await stack.fireAlarms()).toContain(learnerId)
    const reminders = stack.objects.host(learnerId as any).sent.filter((m) => m.channel === "notification")
    expect(reminders).toHaveLength(1)
    expect(reminders[0]).toMatchObject({ reminder: { _tag: "ReviewDue", learnerId, dueCount: 1 } })
    // Running the alarm again sends nothing new: the reminder is out.
    await stack.advance("1 minute")
    await stack.fireAlarms()
    expect(stack.objects.host(learnerId as any).sent.filter((m) => m.channel === "notification")).toHaveLength(1)
  })

  it("carries on from claude.ai over OAuth 2.1, and counts a retried check once", async () => {
    const oauth = await agent.connect("ada")
    expect(await agent.ok(oauth.access_token, "whoami")).toMatchObject({
      learnerId,
      client: oauth.clientId,
      agent: "claude_ai"
    })
    const courses = await agent.ok(oauth.access_token, "list_courses")
    expect(courses.courses.map((c: any) => c.courseId)).toEqual(["logic"])
    const resumed = await agent.ok(oauth.access_token, "start_session", { eventId: ev(4), courseId: "logic" })
    // Claude Code's session went stale over the two days, and the alarm closed it: claude.ai has the course alone.
    expect(resumed.otherAgent).toBeNull()
    expect(resumed.dueReviews.map((r: any) => r.skillId)).toEqual(["truth-tables"])
    // Claude Code coming back now finds claude.ai tutoring the same course.
    const back = await agent.ok(personal, "start_session", { eventId: ev(6), courseId: "logic" })
    expect(back.otherAgent).toBe("claude_ai")

    const history = async () =>
      (await agent.ok(oauth.access_token, "get_skill_history", { courseId: "logic", skillId: "truth-tables" })).checks
    const before = await history()
    expect(before).toHaveLength(1)

    const review = { ...answer(ev(5), resumed.sessionId), kind: "review" }
    const first = await agent.ok(oauth.access_token, "record_check", review)
    // A retry from the same agent, and the same event from the other agent: the same answer, and nothing more kept.
    expect(await agent.ok(oauth.access_token, "record_check", review)).toEqual(first)
    expect(await agent.ok(personal, "record_check", review)).toEqual(first)
    const after = await history()
    expect(after).toHaveLength(2)
    expect(after.filter((c: any) => c.checkId === ev(5))).toHaveLength(1)
    // The same event id carrying a different answer is not a retry: it is refused, not recorded.
    const changed = await agent.tool(oauth.access_token, "record_check", { ...review, outcome: "wrong" })
    expect(changed.isError).toBe(true)
    expect(JSON.stringify(changed.content)).toMatch(/eventId|event id/i)
    expect(await history()).toHaveLength(2)

    // Refresh rotates the token and keeps access to the same course.
    const refreshed = await agent.refresh(oauth.clientId, oauth.refresh_token)
    expect(refreshed.refresh_token).not.toBe(oauth.refresh_token)
    expect((await agent.ok(refreshed.access_token, "list_courses")).courses).toHaveLength(1)
  })
})
