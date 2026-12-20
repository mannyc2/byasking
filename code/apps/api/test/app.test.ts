import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { agentOf, COURSE, ev } from "./support/agent.ts"
import { makeTestApp, ORIGIN } from "./support/harness.ts"

const app = makeTestApp()
const { call } = app
const agent = agentOf(app)
afterAll(() => app.dispose())

describe("OAuth discovery", () => {
  it("answers an anonymous MCP request with the OAuth challenge", async () => {
    for (const method of ["POST", "GET"]) {
      const res = await call("/mcp", {
        method,
        headers: { "content-type": "application/json" },
        ...(method === "POST" ? { body: "{}" } : {})
      })
      expect(res.status).toBe(401)
      const challenge = res.headers.get("www-authenticate")
      expect(challenge).toContain(`resource_metadata="${ORIGIN}/.well-known/oauth-protected-resource/mcp"`)
      // Clients that never step up after a 403 must get write in the first grant, so the challenge asks for both.
      expect(challenge).toContain(`scope="tutor:read tutor:write"`)
    }
  })

  it("answers a browser client's preflight for /mcp", async () => {
    const res = await call("/mcp", {
      method: "OPTIONS",
      headers: { origin: "https://claude.ai", "access-control-request-method": "POST" }
    })
    expect(res.status).toBe(204)
    expect(res.headers.get("access-control-allow-origin")).toBeTruthy()
  })

  it("publishes the resource and authorization server metadata", async () => {
    const resource = (await (await call("/.well-known/oauth-protected-resource/mcp")).json()) as any
    expect(resource).toMatchObject({
      resource: `${ORIGIN}/mcp`,
      authorization_servers: [ORIGIN],
      scopes_supported: ["tutor:read", "tutor:write"]
    })
    const server = (await (await call("/.well-known/oauth-authorization-server")).json()) as any
    expect(server.scopes_supported).toEqual(["tutor:read", "tutor:write"])
    expect(server.registration_endpoint).toBe(`${ORIGIN}/oauth/register`)
  })
})

describe("a course across two agents", () => {
  let personal = ""
  let learnerId = ""
  beforeAll(async () => {
    ;({ learnerId, token: personal } = await agent.personalToken("ada"))
  })

  it("starts in Claude Code with a personal token and carries on from claude.ai over OAuth", async () => {
    const list = await agent.rpc(personal, "tools/list")
    expect(list.status).toBe(200)
    expect(list.json.result.tools.map((t: any) => t.name)).toContain("record_check")
    expect((await agent.tool(personal, "whoami")).structuredContent).toMatchObject({
      learnerId,
      client: "personal",
      agent: "claude_code",
      timeZone: "UTC"
    })

    const created = await agent.tool(personal, "create_course", { eventId: ev(1), ...COURSE })
    expect(created.isError).toBeFalsy()
    const session = (await agent.tool(personal, "start_session", { eventId: ev(2), courseId: "logic" }))
      .structuredContent
    const check = {
      eventId: ev(3),
      sessionId: session.sessionId,
      skillId: "truth-tables",
      kind: "practice",
      outcome: "correct",
      prompted: false,
      hintCount: 0,
      targetLevel: 1
    }
    const first = await agent.tool(personal, "record_check", check)
    expect(first.isError).toBeFalsy()
    // Same eventId again: one check, same answer.
    const again = await agent.tool(personal, "record_check", check)
    expect(again.structuredContent).toEqual(first.structuredContent)
    const history = await agent.tool(personal, "get_skill_history", { courseId: "logic", skillId: "truth-tables" })
    expect(history.structuredContent.checks).toHaveLength(1)

    const oauth = await agent.connect("ada", "tutor:read tutor:write")
    const courses = await agent.tool(oauth.access_token, "list_courses")
    expect(courses.structuredContent.courses.map((c: any) => c.courseId)).toEqual(["logic"])
    expect((await agent.tool(oauth.access_token, "whoami")).structuredContent).toMatchObject({
      learnerId,
      client: oauth.clientId,
      agent: "claude_ai"
    })
    const other = await agent.tool(oauth.access_token, "start_session", { eventId: ev(4), courseId: "logic" })
    expect(other.structuredContent.otherAgent).toBe("claude_code")

    // Refresh rotates the token and keeps access.
    const refreshed = await agent.refresh(oauth.clientId, oauth.refresh_token)
    expect(refreshed.refresh_token).not.toBe(oauth.refresh_token)
    expect((await agent.tool(refreshed.access_token, "list_courses")).structuredContent.courses).toHaveLength(1)
  })

  it("serves no 2025-11-25 sessions", async () => {
    const res = await call("/mcp", {
      method: "POST",
      headers: {
        authorization: `Bearer ${personal}`,
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        "mcp-protocol-version": "2025-11-25"
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "old", version: "1" } }
      })
    })
    expect(res.status).toBe(400)
    expect(res.headers.get("mcp-session-id")).toBeNull()
  })
})

describe("consent", () => {
  const open = async (user: string, scope: string) => {
    const { challenge } = await agent.pkce()
    return agent.consentPage(agent.authorizeUrl(await agent.register(), challenge, scope), user)
  }
  const answerOf = (res: Response) => {
    expect(res.status).toBe(302)
    return new URL(res.headers.get("location")!).searchParams
  }

  it("refuses a consent form posted by a different signed-in account", async () => {
    const page = await open("ada", "tutor:read")
    expect((await agent.answerConsent(page, "bob", ["tutor:read"])).status).toBe(400)
  })

  it("gives no more than the app asked for, whatever the form sends back", async () => {
    const page = await open("ada", "tutor:read")
    expect(page.offered).toBe("tutor:read")
    // The scopes the page offered are signed with it, so they can't be raised either.
    const raised = await agent.answerConsent(page, "ada", ["tutor:write"], { offered: "tutor:read tutor:write" })
    expect(raised.status).toBe(400)
    const answer = answerOf(await agent.answerConsent(page, "ada", ["tutor:write", "tutor:manage"]))
    expect(answer.get("error")).toBe("access_denied")
    expect(answer.get("code")).toBeNull()
  })

  it("gives nothing when every box is cleared", async () => {
    const page = await open("ada", "tutor:read tutor:write")
    expect(answerOf(await agent.answerConsent(page, "ada", [])).get("error")).toBe("access_denied")
  })

  it("offers nothing to an app that asks only for what apps can't have", async () => {
    const { challenge } = await agent.pkce()
    const url = agent.authorizeUrl(await agent.register(), challenge, "tutor:manage")
    const page = await call(url, { headers: { cookie: "test_session=ada" } })
    expect(page.status).toBe(400)
    expect(await page.text()).not.toContain("<form")
  })

  it("lets the form's redirect reach the app, because Chrome holds it to form-action", async () => {
    const { policy } = await open("ada", "tutor:read")
    expect(policy).toContain("form-action 'self' https://claude.ai;")
    expect(policy).not.toContain("script-src")
  })
})

describe("the web app's calls", () => {
  it("says who is signed in", async () => {
    const me = (cookie?: string) => call("/api/me", cookie === undefined ? {} : { headers: { cookie } })
    expect(await (await me()).json()).toEqual({ email: null })
    const signed = await me("test_session=ada")
    expect(signed.headers.get("cache-control")).toBe("no-store")
    expect(await signed.json()).toEqual({ email: "ada@example.com" })
  })

  it("documents the API on a developer's stage and nowhere else", async () => {
    const at = async (stage: string) => {
      const one = makeTestApp({ env: { STAGE: stage } })
      const res = await one.call("/api/docs")
      await one.dispose()
      return res.status
    }
    expect(await at("dev_ada")).toBe(200)
    expect(await at("pr-12")).toBe(404)
    expect(await at("prod")).toBe(404)
  })
})
