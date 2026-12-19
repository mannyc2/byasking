import { Option, Redacted } from "effect"
import { afterAll, beforeEach, describe, expect, it } from "vitest"
import { neededScope } from "../src/auth/middleware.ts"
import { agentOf, COURSE, ev } from "./support/agent.ts"
import { bookmarkAt } from "./support/fakeD1.ts"
import { makeTestApp } from "./support/harness.ts"

const base64Name = (name: string) => `=?base64?${Buffer.from(name).toString("base64")}?=`

describe("neededScope", () => {
  it("reads a plain tool name and a base64-wrapped one the same way", () => {
    expect(neededScope("create_course")).toBe("tutor:write")
    expect(neededScope(base64Name("create_course"))).toBe("tutor:write")
    expect(neededScope(base64Name("list_courses"))).toBe("tutor:read")
  })

  it("asks for nothing when the name is missing, malformed or not a tool", () => {
    expect(neededScope(undefined)).toBeUndefined()
    expect(neededScope("=?base64?%%%?=")).toBeUndefined()
    expect(neededScope(base64Name("outil-é"))).toBeUndefined()
  })
})

describe("personal tokens", () => {
  let standing = true
  const app = makeTestApp({
    credential: () =>
      standing
        ? Option.some({ tokenId: "tok_1", agent: "claude_code", scopes: ["tutor:read", "tutor:write"] } as any)
        : Option.none()
  })
  const agent = agentOf(app)
  beforeEach(() => {
    standing = true
    app.seen.objectCalls = 0
  })
  afterAll(() => app.runtime.dispose())

  it("refuses a forged token without calling a learner's object", async () => {
    const token = Redacted.value((await agent.personalToken("acct_ada")).token)
    const last = token.at(-2) === "A" ? "B" : "A"
    const forged = [
      `${token.slice(0, -2)}${last}${token.at(-1)}`,
      token.replace("acct_ada", "acct_bob"),
      token.replace(/^stp_\d+/, "stp_9"),
      `stp_${"a".repeat(36)}`,
      "stp_"
    ]
    for (const candidate of forged) {
      expect(candidate).not.toBe(token)
      const res = await agent.rpc(candidate, "tools/list")
      expect(res.status, candidate).toBe(401)
      expect(res.headers.get("www-authenticate")).toContain("resource_metadata=")
    }
    expect(app.seen.objectCalls).toBe(0)
    expect(app.seen.d1.queries).toBe(0)
  })

  it("asks the learner's object every time, so a revoked token stops at the next call", async () => {
    const token = Redacted.value((await agent.personalToken("acct_ada")).token)
    expect((await agent.rpc(token, "tools/list")).status).toBe(200)
    expect((await agent.rpc(token, "tools/list")).status).toBe(200)
    expect(app.seen.objectCalls).toBe(2)
    standing = false
    expect((await agent.rpc(token, "tools/list")).status).toBe(401)
  })
})

describe("scopes and limits", () => {
  it("asks a read-only connection to step up before a write, and hides write tools from it", async () => {
    const app = makeTestApp()
    const agent = agentOf(app)
    const oauth = await agent.connect("bob", "tutor:read")
    const list = await agent.rpc(oauth.access_token, "tools/list")
    expect(list.json.result.tools.map((t: any) => t.name)).not.toContain("create_course")
    const params = { name: "create_course", arguments: { eventId: ev(9), ...COURSE } }
    for (const name of ["create_course", base64Name("create_course")]) {
      const write = await agent.rpc(oauth.access_token, "tools/call", params, { "mcp-name": name })
      expect(write.status).toBe(403)
      const challenge = write.headers.get("www-authenticate")
      expect(challenge).toContain(`error="insufficient_scope"`)
      expect(challenge).toContain(`scope="tutor:read tutor:write"`)
    }
    await app.runtime.dispose()
  })

  it("answers 429 over the edge limit, counted per learner and token", async () => {
    const app = makeTestApp({ allow: () => false })
    const agent = agentOf(app)
    const res = await agent.rpc(Redacted.value((await agent.personalToken("acct_ada")).token), "tools/list")
    expect(res.status).toBe(429)
    expect(res.headers.get("retry-after")).toBe("60")
    expect(app.seen.limited).toEqual(["acct_ada:tok_1"])
    await app.runtime.dispose()
  })
})

describe("the D1 bookmark on /api/*", () => {
  const app = makeTestApp()
  const { call, seen } = app
  const ada = { cookie: "test_session=ada" }
  afterAll(() => app.runtime.dispose())

  it("comes back on an API call, and the next call's session starts from it", async () => {
    const first = await call("/api/whoami", { headers: ada })
    expect(first.status).toBe(200)
    const bookmark = first.headers.get("x-d1-bookmark")
    expect(bookmark).toBe(bookmarkAt(seen.d1.queries))
    const second = await call("/api/whoami", { headers: { ...ada, "x-d1-bookmark": bookmark! } })
    expect(second.headers.get("x-d1-bookmark")! > bookmark!).toBe(true)
    expect(seen.d1.opened).toEqual(["first-unconstrained", bookmark])
  })

  it("starts a fresh session for a bookmark D1 couldn't have given", async () => {
    seen.d1.opened.length = 0
    expect((await call("/api/whoami", { headers: { ...ada, "x-d1-bookmark": "first-primary'; --" } })).status).toBe(200)
    expect(seen.d1.opened).toEqual(["first-unconstrained"])
  })

  it("stays off pages outside /api", async () => {
    const agent = agentOf(app)
    const { challenge } = await agent.pkce()
    const page = await call(agent.authorizeUrl(await agent.register(), challenge, "tutor:read"), { headers: ada })
    expect(page.status).toBe(200)
    expect(page.headers.get("x-d1-bookmark")).toBeNull()
  })

  it("is refused to a call from another site, before D1 is read", async () => {
    const before = seen.d1.queries
    for (const headers of [{ origin: "https://evil.test" }, { "sec-fetch-site": "cross-site" }]) {
      expect((await call("/api/courses", { headers: { ...ada, ...headers } })).status).toBe(403)
    }
    expect((await call("/api/courses")).status).toBe(401)
    expect(seen.d1.queries).toBe(before)
  })
})
