import { afterEach, describe, expect, it } from "vitest"
import { hostOf } from "../src/auth/grants.ts"
import { agentOf } from "./support/agent.ts"
import { makeTestApp, ORIGIN } from "./support/harness.ts"

interface Grant {
  readonly grantId: string
  readonly agent: string
  readonly host: string
  readonly scopes: ReadonlyArray<string>
  readonly lastUsedAt: string | null
}

const open: Array<ReturnType<typeof makeTestApp>> = []
afterEach(async () => {
  await Promise.all(open.splice(0).map((app) => app.dispose()))
})

const setup = () => {
  const app = makeTestApp()
  open.push(app)
  const signedIn = (user: string, headers: Record<string, string> = {}) => ({
    cookie: `test_session=${user}`,
    ...headers
  })
  const grantsOf = async (user: string) => {
    const res = await app.call("/api/grants", { headers: signedIn(user) })
    expect(res.status).toBe(200)
    expect(res.headers.get("cache-control")).toBe("no-store")
    return (await res.json<{ grants: ReadonlyArray<Grant> }>()).grants
  }
  const revoke = (user: string, grantId: string, headers: Record<string, string> = { origin: ORIGIN }) =>
    app.call(`/api/grants/${encodeURIComponent(grantId)}`, { method: "DELETE", headers: signedIn(user, headers) })
  return { agent: agentOf(app), app, grantsOf, revoke }
}

describe("GET /api/grants", () => {
  it("lists each agent let in, where it reaches and what it may do, and when it was last used", async () => {
    const { agent, grantsOf } = setup()
    expect(await grantsOf("ada")).toEqual([])

    const { access_token } = await agent.connect("ada", "tutor:read tutor:write")
    const [grant] = await grantsOf("ada")
    expect(grant).toEqual({
      grantId: expect.any(String),
      agent: "claude_ai",
      host: "claude.ai",
      scopes: ["tutor:read", "tutor:write"],
      lastUsedAt: null
    })
    expect(await grantsOf("bob")).toEqual([])

    await agent.tool(access_token, "whoami")
    const [used] = await grantsOf("ada")
    expect(used?.grantId).toBe(grant?.grantId)
    expect(used?.lastUsedAt).toMatch(/^\d{4}-\d\d-\d\dT/)
  })

  it("refuses a signed-out page and another site", async () => {
    const { app } = setup()
    expect((await app.call("/api/grants")).status).toBe(401)
    for (const elsewhere of [{ origin: "https://evil.test" }, { "sec-fetch-site": "cross-site" }]) {
      const res = await app.call("/api/grants", { headers: { cookie: "test_session=ada", ...elsewhere } })
      expect(res.status).toBe(403)
    }
  })
})

describe("DELETE /api/grants/:grantId", () => {
  it("lets the agent out at once, and only for the learner whose grant it is", async () => {
    const { agent, grantsOf, revoke } = setup()
    const { access_token } = await agent.connect("ada", "tutor:read")
    const [grant] = await grantsOf("ada")
    const grantId = grant?.grantId ?? ""

    // Bob can't tell Ada's grant from one that isn't there, and it goes on working.
    const theirs = await revoke("bob", grantId)
    expect(theirs.status).toBe(404)
    expect(await theirs.json()).toMatchObject({ error: "not_found" })
    expect((await agent.rpc(access_token, "tools/call", { name: "whoami", arguments: {} })).status).toBe(200)

    const revoked = await revoke("ada", grantId)
    expect(revoked.status).toBe(204)
    expect(await revoked.text()).toBe("")
    expect(await grantsOf("ada")).toEqual([])
    expect((await agent.rpc(access_token, "tools/call", { name: "whoami", arguments: {} })).status).toBe(401)
    expect((await revoke("ada", grantId)).status).toBe(404)
  })

  it("refuses a signed-out caller and another site", async () => {
    const { agent, grantsOf, revoke } = setup()
    await agent.connect("ada", "tutor:read")
    const [grant] = await grantsOf("ada")
    const grantId = grant?.grantId ?? ""
    expect((await revoke("nobody", grantId)).status).toBe(401)
    expect((await revoke("ada", grantId, { origin: "https://evil.test" })).status).toBe(403)
    expect((await revoke("ada", grantId, {})).status).toBe(403)
    expect(await grantsOf("ada")).toHaveLength(1)
  })
})

describe("hostOf", () => {
  it("is where an address goes, or the whole of one that isn't a URL", () => {
    expect(hostOf("https://claude.ai/api/mcp/auth_callback")).toBe("claude.ai")
    expect(hostOf("http://127.0.0.1:33418/callback")).toBe("127.0.0.1")
    expect(hostOf("cursor://anysphere.cursor-retrieval/oauth/callback")).toBe("anysphere.cursor-retrieval")
    expect(hostOf("not a url")).toBe("not a url")
  })
})
