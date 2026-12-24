import { afterAll, describe, expect, it } from "vitest"
import { Effect, Layer, Option } from "effect"
import { HttpServerRequest } from "effect/http"
import { TokenEdgeVerifier } from "@tutor/auth"
import { LearnerId } from "@tutor/domain"
import { neededScope } from "../src/auth/middleware.ts"
import { isCrossSite } from "../src/auth/request.ts"
import { TokenVerifierLive } from "../src/auth/tokenKeys.ts"
import { agentOf, COURSE, ev } from "./support/agent.ts"
import { bookmarkAt } from "../src/testing/sqlite.ts"
import { CryptoLive } from "../src/testing/bindings.ts"
import { appForTest, ConfigTest, makeTestApp, ORIGIN } from "./support/harness.ts"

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
  const app = makeTestApp()
  const agent = agentOf(app)
  afterAll(() => app.dispose())

  it("refuses a forged token without calling a learner's object", async () => {
    const { learnerId, token } = await agent.personalToken("ada")
    const bob = await app.learnerFor("bob")
    const before = { objectCalls: app.seen.objectCalls, queries: app.seen.d1.queries }
    const last = token.at(-2) === "A" ? "B" : "A"
    const forged = [
      `${token.slice(0, -2)}${last}${token.at(-1)}`,
      token.replace(learnerId, bob.learnerId),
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
    expect({ objectCalls: app.seen.objectCalls, queries: app.seen.d1.queries }).toEqual(before)
  })

  it("asks the learner's object every time, so a revoked token stops at the next call", async () => {
    const { revoke, token } = await agent.personalToken("ada")
    const before = app.seen.objectCalls
    expect((await agent.rpc(token, "tools/list")).status).toBe(200)
    expect((await agent.rpc(token, "tools/list")).status).toBe(200)
    expect(app.seen.objectCalls).toBe(before + 2)
    await revoke()
    expect((await agent.rpc(token, "tools/list")).status).toBe(401)
  })
})

describe("scopes and limits", () => {
  it("asks a read-only connection to step up before a write, and hides write tools from it", async () => {
    const app = appForTest()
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
  })

  it("answers 429 over the edge limit, counted per learner and token", async () => {
    const app = appForTest({ allow: () => false })
    const agent = agentOf(app)
    const { learnerId, token, tokenId } = await agent.personalToken("ada")
    const res = await agent.rpc(token, "tools/call", { name: "list_courses", arguments: {} })
    expect(res.status).toBe(429)
    expect(res.headers.get("retry-after")).toBe("60")
    expect(app.seen.limited).toEqual([`${learnerId}:${tokenId}`])

    // Finding out what there is doesn't count, and a call can't pass itself off as that.
    expect((await agent.rpc(token, "tools/list")).status).toBe(200)
    expect((await agent.rpc(token, "server/discover")).status).toBe(200)
    const disguised = await agent.rpc(
      token,
      "tools/call",
      { name: "list_courses", arguments: {} },
      { "mcp-method": "tools/list" }
    )
    expect(disguised.status).toBe(400)
    expect(app.seen.limited).toHaveLength(1)
  })

  it("refuses a scope apps can't have without asking them to step up to it", async () => {
    const app = appForTest()
    const agent = agentOf(app)
    const { access_token } = await agent.connect("ada", "tutor:read tutor:write")
    const res = await agent.rpc(access_token, "tools/call", {
      name: "delete_course",
      arguments: { eventId: ev(1), courseId: "logic" }
    })
    expect(res.status).toBe(403)
    expect(res.headers.get("www-authenticate")).toBeNull()
    expect(res.json.error).toBe("not_for_apps")
  })
})

describe("token key rotation", () => {
  const keyed = (TOKEN_EDGE_KEY_VERSION: string, TOKEN_EDGE_KEY: string, TOKEN_EDGE_KEY_PREVIOUS?: string) =>
    ConfigTest({
      TOKEN_EDGE_KEY_VERSION,
      TOKEN_EDGE_KEY,
      ...(TOKEN_EDGE_KEY_PREVIOUS === undefined ? {} : { TOKEN_EDGE_KEY_PREVIOUS })
    })
  const on = <A>(config: ReturnType<typeof keyed>, use: (verifier: TokenEdgeVerifier["Service"]) => Effect.Effect<A>) =>
    Effect.runPromise(
      Effect.flatMap(TokenEdgeVerifier, use).pipe(
        Effect.provide(TokenVerifierLive.pipe(Layer.provide(Layer.merge(config, CryptoLive))))
      )
    )
  const learner = { learnerId: LearnerId.make("lrn_ada"), jurisdiction: "g" as const }

  it("signs with the current key, and takes the one before it until the next rotation", async () => {
    const first = await on(keyed("1", "key-one"), (verifier) => verifier.mint(learner))
    const second = keyed("2", "key-two", "key-one")
    expect((await on(second, (verifier) => verifier.mint(learner))).token).toMatch(/^stp_2_/)
    expect(Option.isSome(await on(second, (verifier) => verifier.verifyEdge(first.token)))).toBe(true)
    const third = keyed("3", "key-three", "key-two")
    expect(Option.isSome(await on(third, (verifier) => verifier.verifyEdge(first.token)))).toBe(false)
  })
})

describe("isCrossSite", () => {
  const from = (method: string, headers: Record<string, string>) =>
    isCrossSite(HttpServerRequest.fromWeb(new Request(`${ORIGIN}/api/courses`, { method, headers })))

  it("lets a read through unless something says it came from elsewhere", () => {
    expect(from("GET", {})).toBe(false)
    expect(from("GET", { "sec-fetch-site": "none" })).toBe(false)
    expect(from("GET", { "sec-fetch-site": "same-origin" })).toBe(false)
    expect(from("GET", { "sec-fetch-site": "same-site" })).toBe(true)
    expect(from("GET", { "sec-fetch-site": "cross-site", origin: ORIGIN })).toBe(true)
    expect(from("GET", { origin: "https://evil.test" })).toBe(true)
  })

  it.each(["POST", "PUT", "PATCH", "DELETE"])("makes a %s show that it came from here", (method) => {
    expect(from(method, {})).toBe(true)
    expect(from(method, { "sec-fetch-site": "none" })).toBe(true)
    expect(from(method, { origin: "null" })).toBe(true)
    expect(from(method, { "sec-fetch-site": "same-origin", origin: "https://evil.test" })).toBe(true)
    expect(from(method, { origin: ORIGIN })).toBe(false)
    expect(from(method, { "sec-fetch-site": "same-origin" })).toBe(false)
  })
})

describe("the D1 bookmark on /api/*", () => {
  const app = makeTestApp()
  const { call, seen } = app
  const ada = { cookie: "test_session=ada" }
  afterAll(() => app.dispose())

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
    const hex = "0".repeat(32)
    for (const bookmark of ["first-primary'; --", "0".repeat(33), `${hex}0-1`, [hex, hex, hex, hex, "0"].join("-")]) {
      seen.d1.opened.length = 0
      expect((await call("/api/whoami", { headers: { ...ada, "x-d1-bookmark": bookmark } })).status).toBe(200)
      expect(seen.d1.opened, bookmark).toEqual(["first-unconstrained"])
    }
  })

  it("starts a fresh session when D1 won't open one from a stale bookmark", async () => {
    const stale = "00000001-00000002"
    seen.d1.refuses = stale
    seen.d1.opened.length = 0
    expect((await call("/api/whoami", { headers: { ...ada, "x-d1-bookmark": stale } })).status).toBe(200)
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
