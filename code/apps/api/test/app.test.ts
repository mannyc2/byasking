import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { DatabaseSync } from "node:sqlite"
import { Effect, Layer, ManagedRuntime } from "effect"
import * as D1Client from "@effect/sql-d1/D1Client"
import { GLOBAL_MIGRATIONS, TokenStore } from "@tutor/auth"
import { ladderNext } from "@tutor/scheduler"
import { inProcessStore, LearnerEngine } from "@tutor/learner-store"
import { makeLegacyLane } from "@tutor/learner-store/legacyLane"
import { nodeSql } from "../../../packages/learner-store/test/nodeSql.ts"
import { fakeD1 } from "../../../packages/auth/test/fakeD1.ts"
import { type ApiDeps, makeApi } from "../src/app.ts"
import { makeStatelessLane } from "../src/mcpLane.ts"
import { KvTable, kvNamespace, localBackend } from "../src/oauthStore.ts"

const ORIGIN = "https://mcp.tutor.test"
const db = fakeD1()
for (const m of GLOBAL_MIGRATIONS) db.exec(m.sql)
const runtime = ManagedRuntime.make(TokenStore.layer.pipe(Layer.provide(D1Client.layer({ db }))))
const tokens = <A>(f: (s: TokenStore["Service"]) => Effect.Effect<A, unknown>) =>
  runtime.runPromise(Effect.gen(function*() { return yield* f(yield* TokenStore) }))

const engines = new Map<string, LearnerEngine>()
const engineFor = (learnerId: string) => {
  let engine = engines.get(learnerId)
  if (!engine) {
    engine = new LearnerEngine(nodeSql(new DatabaseSync(":memory:")), { schedule: ladderNext, newId: () => crypto.randomUUID() })
    engines.set(learnerId, engine)
  }
  return engine
}

const lane = makeStatelessLane()
// In production each learner's Durable Object holds its own legacy lane; one shared lane stands in here.
const legacyLane = makeLegacyLane()
const users: Record<string, { id: string; email: string }> = {
  ada: { id: "acct_ada", email: "ada@example.com" },
  bob: { id: "acct_bob", email: "bob@example.com" }
}
const sent: Array<{ email: string; callbackPath: string }> = []
const deps: ApiDeps = {
  authenticatePersonal: (token) => tokens((s) => s.authenticate(token)),
  timeZoneOf: (id) => tokens((s) => s.timeZoneOf(id)),
  storeFor: (p) => inProcessStore(engineFor(p.learnerId), p),
  stateless: lane.handle,
  legacy: (request, principal, store) => legacyLane.handle(request, principal, store),
  currentUser: async (request) => {
    const match = /test_session=(\w+)/.exec(request.headers.get("cookie") ?? "")
    return match ? users[match[1]!] ?? null : null
  },
  sendMagicLink: async (_request, email, callbackPath) => void sent.push({ email, callbackPath }),
  authRoutes: async () => new Response("auth", { status: 200 }),
  consentSecret: "test-consent-secret-at-least-32-characters",
  ensureAccount: (user) => tokens((s) => s.ensureAccount(user))
}

const api = makeApi({ origin: ORIGIN })
// The OAuth library runs on the same store the Durable Object holds in production.
const env = { OAUTH_KV: kvNamespace(localBackend(new KvTable(nodeSql()))) }
const ctx = { waitUntil: () => {}, passThroughOnException: () => {}, props: {} } as any
const call = (input: string, init?: RequestInit) => api.fetch(new Request(new URL(input, ORIGIN), init), env, ctx, deps)

let id = 0
const META = {
  "io.modelcontextprotocol/protocolVersion": "2026-07-28",
  "io.modelcontextprotocol/clientCapabilities": {},
  "io.modelcontextprotocol/clientInfo": { name: "test", version: "1" }
}
const rpc = async (token: string, method: string, params: Record<string, unknown> = {}) => {
  const res = await call("/mcp", {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      "mcp-protocol-version": "2026-07-28",
      "mcp-method": method,
      ...(typeof params.name === "string" ? { "mcp-name": params.name } : {})
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: ++id, method, params: { ...params, _meta: META } })
  })
  const text = await res.text()
  const json = text === "" ? null : text.startsWith("{") ? JSON.parse(text) : JSON.parse(text.split("\n").find((l) => l.startsWith("data:"))!.slice(5))
  return { status: res.status, headers: res.headers, json }
}
const tool = async (token: string, name: string, args: Record<string, unknown> = {}) => {
  const r = await rpc(token, "tools/call", { name, arguments: args })
  return r.json.result
}

const ev = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`
const COURSE = {
  courseId: "logic",
  title: "Logic",
  skills: [
    { id: "truth-tables", name: "Truth tables", prerequisites: [] },
    { id: "implication", name: "Implication", prerequisites: ["truth-tables"] }
  ]
}

const pkce = async () => {
  const verifier = "v".repeat(43)
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))
  const challenge = Buffer.from(digest).toString("base64url")
  return { verifier, challenge }
}

/** Runs the whole claude.ai connector flow: register, sign in, consent, code for tokens. */
const connect = async (user: string, scope: string) => {
  const reg = await call("/oauth/register", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      client_name: "Claude",
      redirect_uris: ["https://claude.ai/api/mcp/auth_callback"],
      token_endpoint_auth_method: "none",
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"]
    })
  })
  expect(reg.status).toBe(201)
  const client = (await reg.json()) as any
  const { verifier, challenge } = await pkce()
  const authorizeUrl = `/authorize?${new URLSearchParams({
    response_type: "code",
    client_id: client.client_id,
    redirect_uri: "https://claude.ai/api/mcp/auth_callback",
    scope,
    state: "xyz",
    code_challenge: challenge,
    code_challenge_method: "S256",
    resource: `${ORIGIN}/mcp`
  })}`
  const anonymous = await call(authorizeUrl, { redirect: "manual" })
  expect(anonymous.status).toBe(302)
  expect(anonymous.headers.get("location")).toContain("/sign-in?return_to=%2Fauthorize")

  const page = await call(authorizeUrl, { headers: { cookie: `test_session=${user}` } })
  expect(page.status).toBe(200)
  const html = await page.text()
  expect(html).toContain("Allow Claude to tutor you?")
  const handle = /name="handle" value="([^"]+)"/.exec(html)![1]!
  const csrf = /name="csrf" value="([^"]+)"/.exec(html)![1]!
  const consentCookie = page.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ")
  const form = new URLSearchParams({ handle, csrf, decision: "approve" })
  for (const s of scope.split(" ")) form.append("scope", s)
  const approved = await call("/authorize", {
    method: "POST",
    headers: { cookie: `test_session=${user}; ${consentCookie}`, "content-type": "application/x-www-form-urlencoded", origin: ORIGIN },
    body: form
  })
  expect(approved.status).toBe(302)
  const back = new URL(approved.headers.get("location")!)
  expect(back.origin).toBe("https://claude.ai")
  expect(back.searchParams.get("state")).toBe("xyz")
  const tokenRes = await call("/oauth/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code: back.searchParams.get("code")!,
      code_verifier: verifier,
      client_id: client.client_id,
      redirect_uri: "https://claude.ai/api/mcp/auth_callback",
      resource: `${ORIGIN}/mcp`
    })
  })
  expect(tokenRes.status).toBe(200)
  return { ...((await tokenRes.json()) as any), clientId: client.client_id }
}

let personal = ""
beforeAll(async () => {
  await tokens((s) => s.ensureAccount({ ...users.ada!, timeZone: "America/New_York" }))
  personal = (await tokens((s) => s.create({ accountId: "acct_ada", name: "Laptop", agent: "claude_code", scopes: ["tutor:read", "tutor:write"] }))).token
})
afterAll(() => runtime.dispose())

describe("the API Worker", () => {
  it("answers an anonymous MCP request with the OAuth challenge and publishes resource metadata", async () => {
    const res = await call("/mcp", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" })
    expect(res.status).toBe(401)
    expect(res.headers.get("www-authenticate")).toContain(`resource_metadata="${ORIGIN}/.well-known/oauth-protected-resource/mcp"`)
    // Clients that never step up after a 403 must get write in the first grant, so the challenge asks for both.
    expect(res.headers.get("www-authenticate")).toContain(`scope="tutor:read tutor:write"`)
    const meta = (await (await call("/.well-known/oauth-protected-resource/mcp")).json()) as any
    expect(meta).toMatchObject({ resource: `${ORIGIN}/mcp`, authorization_servers: [ORIGIN], scopes_supported: ["tutor:read", "tutor:write"] })
    const as = (await (await call("/.well-known/oauth-authorization-server")).json()) as any
    expect(as.scopes_supported).toEqual(["tutor:read", "tutor:write", "tutor:manage"])
    expect(as.registration_endpoint).toBe(`${ORIGIN}/oauth/register`)
  })

  it("refuses a made-up personal token before touching the database", async () => {
    const r = await rpc("stp_" + "a".repeat(36), "tools/list")
    expect(r.status).toBe(401)
  })

  it("runs a course from Claude Code with a personal token, then carries it on from claude.ai over OAuth", async () => {
    const list = await rpc(personal, "tools/list")
    expect(list.status).toBe(200)
    expect(list.json.result.tools.map((t: any) => t.name)).toContain("record_check")

    const who = await tool(personal, "whoami")
    expect(who.structuredContent).toMatchObject({ learnerId: "acct_ada", client: "personal", timeZone: "America/New_York" })

    const created = await tool(personal, "create_course", { eventId: ev(1), ...COURSE })
    expect(created.isError).toBeFalsy()
    const session = (await tool(personal, "start_session", { eventId: ev(2), courseId: "logic" })).structuredContent
    const check = {
      eventId: ev(3), sessionId: session.sessionId, skillId: "truth-tables", kind: "practice", outcome: "correct",
      prompted: false, hintCount: 0, targetLevel: 1, question: "Truth table of AND?", answerSummary: "Only both true"
    }
    const first = await tool(personal, "record_check", check)
    expect(first.isError).toBeFalsy()
    // Same eventId again: one check, same answer.
    const again = await tool(personal, "record_check", check)
    expect(again.structuredContent).toEqual(first.structuredContent)
    expect((await tool(personal, "get_skill_history", { courseId: "logic", skillId: "truth-tables" })).structuredContent.checks).toHaveLength(1)

    const oauth = await connect("ada", "tutor:read tutor:write")
    expect(oauth.access_token).not.toMatch(/^stp_/)
    expect(oauth.refresh_token).toBeTruthy()
    const courses = await tool(oauth.access_token, "list_courses")
    expect(courses.structuredContent.courses.map((c: any) => c.courseId)).toEqual(["logic"])
    const fromClaude = await tool(oauth.access_token, "whoami")
    expect(fromClaude.structuredContent).toMatchObject({ learnerId: "acct_ada", client: oauth.clientId, timeZone: "America/New_York" })
    const otherSession = await tool(oauth.access_token, "start_session", { eventId: ev(4), courseId: "logic" })
    expect(otherSession.structuredContent.otherAgent).toContain("Claude Code")

    // Refresh rotates the token and keeps access.
    const refreshed = (await (await call("/oauth/token", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: oauth.refresh_token, client_id: oauth.clientId })
    })).json()) as any
    expect(refreshed.refresh_token).not.toBe(oauth.refresh_token)
    expect((await tool(refreshed.access_token, "list_courses")).structuredContent.courses).toHaveLength(1)
  })

  it("serves 2025-11-25 clients on the legacy lane with the same token and the same courses", async () => {
    const headers = (session?: string) => ({
      authorization: `Bearer ${personal}`,
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      "mcp-protocol-version": "2025-11-25",
      ...(session ? { "mcp-session-id": session } : {})
    })
    const body = async (res: Response) => {
      const text = await res.text()
      const data = text.split("\n").find((l) => l.startsWith("data:"))
      return JSON.parse(data ? data.slice(5) : text)
    }
    const init = await call("/mcp", {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "old-client", version: "1" } } })
    })
    expect(init.status).toBe(200)
    const session = init.headers.get("mcp-session-id")!
    expect(session).toBeTruthy()
    const courses = await body(await call("/mcp", {
      method: "POST",
      headers: headers(session),
      body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "list_courses", arguments: {} } })
    }))
    expect(courses.result.structuredContent.courses.map((c: any) => c.courseId)).toEqual(["logic"])
  })

  it("tells the web app who is signed in, through /api on the web app's origin", async () => {
    const me = (cookie?: string) =>
      api.fetch(new Request("https://app.tutor.test/api/me", cookie ? { headers: { cookie } } : {}), env, ctx, deps)
    expect(await (await me()).json()).toEqual({ email: null })
    const signed = await me("test_session=ada")
    expect(signed.headers.get("cache-control")).toBe("no-store")
    expect(await signed.json()).toEqual({ email: "ada@example.com" })
  })

  it("asks a read-only connection to step up before a write, and hides write tools from it", async () => {
    const oauth = await connect("bob", "tutor:read")
    const list = await rpc(oauth.access_token, "tools/list")
    expect(list.json.result.tools.map((t: any) => t.name)).not.toContain("create_course")
    const write = await rpc(oauth.access_token, "tools/call", { name: "create_course", arguments: { eventId: ev(9), ...COURSE } })
    expect(write.status).toBe(403)
    expect(write.headers.get("www-authenticate")).toContain(`error="insufficient_scope"`)
    expect(write.headers.get("www-authenticate")).toContain(`scope="tutor:read tutor:write"`)
  })

  it("refuses a consent form posted by a different signed-in account", async () => {
    const reg = (await (await call("/oauth/register", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ client_name: "X", redirect_uris: ["https://x.example/cb"], token_endpoint_auth_method: "none" })
    })).json()) as any
    const { challenge } = await pkce()
    const url = `/authorize?${new URLSearchParams({
      response_type: "code", client_id: reg.client_id, redirect_uri: "https://x.example/cb", scope: "tutor:read",
      code_challenge: challenge, code_challenge_method: "S256", resource: `${ORIGIN}/mcp`
    })}`
    const page = await call(url, { headers: { cookie: "test_session=ada" } })
    const html = await page.text()
    const handle = /name="handle" value="([^"]+)"/.exec(html)![1]!
    const csrf = /name="csrf" value="([^"]+)"/.exec(html)![1]!
    const res = await call("/authorize", {
      method: "POST",
      headers: { cookie: `test_session=bob; ${page.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ")}`, "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ handle, csrf, decision: "approve", scope: "tutor:read" })
    })
    expect(res.status).toBe(400)
  })

  it("sends a magic link back to the page that asked, and never to another site", async () => {
    const res = await call("/sign-in", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ email: "ada@example.com", return_to: "/authorize?client_id=1" })
    })
    expect(res.status).toBe(200)
    await call("/sign-in", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ email: "ada@example.com", return_to: "//evil.example/" })
    })
    expect(sent).toEqual([
      { email: "ada@example.com", callbackPath: "/authorize?client_id=1" },
      { email: "ada@example.com", callbackPath: "/" }
    ])
  })
})

describe("session page API", () => {
  const meno = {
    skillId: "meno",
    captions: ["Meno says inquiry is impossible."],
    scene: {
      _tag: "Diagram",
      nodes: [
        { id: "p1", text: "You either know a thing or you don't.", why: "Meno's first premise." },
        { id: "c", text: "So inquiry is impossible.", why: "What Meno concludes." }
      ],
      joins: [{ from: ["p1"], to: "c" }]
    },
    cues: [],
    ask: { _tag: "stage", prompt: "Which premise would you question?", pick: "node" }
  }
  const asAda = { cookie: "test_session=ada" }
  const answer = (body: unknown, headers: Record<string, string> = {}) =>
    call("/api/session/meno/answer", {
      method: "POST",
      headers: { ...asAda, "content-type": "application/json", origin: ORIGIN, ...headers },
      body: JSON.stringify(body)
    })

  let beatId = ""
  beforeAll(async () => {
    const agent = { learnerId: "acct_ada", tokenId: "tok_agent", client: "personal", agent: "claude_code", scopes: ["tutor:write"], timeZone: "UTC" } as any
    const store = inProcessStore(engineFor("acct_ada"), agent)
    const { createCourse, startSession, showBeat } = await import("@tutor/core")
    const run = <A>(e: Effect.Effect<A, unknown>) => Effect.runPromise(e)
    await run(store.call(createCourse, { eventId: ev(900), courseId: "meno", title: "Meno", skills: [{ id: "meno", name: "Meno", prerequisites: [] }] } as any))
    const { sessionId } = await run(store.call(startSession, { eventId: ev(901), courseId: "meno" } as any))
    beatId = (await run(store.call(showBeat, { eventId: ev(902), sessionId, beat: meno } as any))).beatId
  })

  it("asks a signed-out visitor to sign in, and hides other learners' courses", async () => {
    expect((await call("/api/session/meno")).status).toBe(401)
    expect((await call("/api/session/meno", { headers: { cookie: "test_session=bob" } })).status).toBe(404)
  })

  it("shows the session and takes the learner's answer from the page", async () => {
    const view = await (await call("/api/session/meno", { headers: asAda })).json() as any
    expect(view.session.agent).toBe("Claude Code")
    expect(view.beats.map((b: any) => b.beatId)).toEqual([beatId])

    const ok = await answer({ eventId: ev(903), beatId, text: "The first premise", picked: ["p1"] })
    expect(ok.status).toBe(200)
    const after = await (await call(`/api/session/meno?after=${view.seq}`, { headers: asAda })).json() as any
    expect(after.beats[0].answer).toMatchObject({ text: "The first premise", picked: ["p1"] })

    const twice = await answer({ eventId: ev(904), beatId, text: "Again", picked: [] })
    expect(twice.status).toBe(422)
    expect(((await twice.json()) as any).message).toBe("This question already has your answer")
  })

  it("refuses answers from another site or not sent as JSON", async () => {
    expect((await answer({ eventId: ev(905), beatId, text: "x", picked: [] }, { origin: "https://evil.test" })).status).toBe(403)
    const form = await call("/api/session/meno/answer", {
      method: "POST",
      headers: { ...asAda, "content-type": "application/x-www-form-urlencoded" },
      body: "text=x"
    })
    expect(form.status).toBe(415)
  })
})
