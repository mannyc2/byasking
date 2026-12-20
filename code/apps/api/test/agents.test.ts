import { afterEach, describe, expect, it, vi } from "vitest"
import { DateTime, Effect } from "effect"
import { agentsOfGrants } from "../src/auth/grants.ts"
import { agentOf } from "./support/agent.ts"
import { makeTestApp, ORIGIN } from "./support/harness.ts"

const DAY = 86_400_000
const START = 1_800_000_000_000
const open: Array<ReturnType<typeof makeTestApp>> = []
const setup = () => {
  const app = makeTestApp()
  open.push(app)
  const ask = (headers: Record<string, string> = { cookie: "test_session=ada" }) => app.call("/api/agents", { headers })
  const agentsOf = async (user: string) => {
    const res = await ask({ cookie: `test_session=${user}` })
    expect(res.status).toBe(200)
    const { address, agents } = await res.json<{ address: string; agents: ReadonlyArray<string> }>()
    expect(address).toBe(`${ORIGIN}/mcp`)
    return agents
  }
  return { agent: agentOf(app), agentsOf, ask }
}
afterEach(async () => {
  vi.useRealTimers()
  await Promise.all(open.splice(0).map((app) => app.dispose()))
})

/** Moves the clock on, and leaves timers real. */
const at = (time: number) => {
  vi.useFakeTimers({ toFake: ["Date"] })
  vi.setSystemTime(time)
}

describe("/api/agents", () => {
  it("puts the agent let in last first, and drops one that is cut off", async () => {
    const { agent, agentsOf } = setup()
    expect(await agentsOf("ada")).toEqual([])

    await agent.connect("ada", "tutor:read tutor:write")
    const laptop = await agent.personalToken("ada")
    expect(await agentsOf("ada")).toEqual(["claude_code", "claude_ai"])
    expect(await agentsOf("bob")).toEqual([])

    await laptop.revoke()
    expect(await agentsOf("ada")).toEqual(["claude_ai"])
  })

  it("names an agent once, where it was last let in", async () => {
    const { agent, agentsOf } = setup()
    at(START)
    await agent.personalToken("ada", { agent: "claude_ai" })
    at(START + 2000)
    await agent.personalToken("ada", { agent: "cursor" })
    at(START + 4000)
    await agent.connect("ada", "tutor:read")
    expect(await agentsOf("ada")).toEqual(["claude_ai", "cursor"])
  })

  it("leaves out a token and a grant that have expired", async () => {
    const { agent, agentsOf } = setup()
    at(START)
    await agent.connect("ada", "tutor:read")
    await agent.personalToken("ada", { expiresInDays: 1 })
    at(START + 2 * DAY)
    expect(await agentsOf("ada")).toEqual(["claude_ai"])
    at(START + 31 * DAY)
    expect(await agentsOf("ada")).toEqual([])
  })

  it("is never cached, and carries the D1 bookmark", async () => {
    const res = await setup().ask()
    expect(res.headers.get("cache-control")).toBe("no-store")
    expect(res.headers.get("x-d1-bookmark")).toBeTruthy()
  })

  it("refuses a signed-out page and another site", async () => {
    const { ask } = setup()
    expect((await ask({})).status).toBe(401)
    for (const elsewhere of [
      { origin: "https://evil.test" },
      { "sec-fetch-site": "cross-site" },
      { "sec-fetch-site": "same-site" }
    ]) {
      expect((await ask({ cookie: "test_session=ada", ...elsewhere })).status).toBe(403)
    }
  })
})

describe("agentsOfGrants", () => {
  it("reads every page, and leaves out grants in their last minute and ones with no agent", async () => {
    const now = 1_800_000_000
    at(now * 1000)
    const grant = (id: string, fields: { readonly agent?: string; readonly expiresAt?: number } = {}) => ({
      id,
      clientId: "c",
      userId: "u",
      scope: [],
      metadata: "agent" in fields ? { agent: fields.agent } : {},
      createdAt: now - 100,
      ...(fields.expiresAt === undefined ? {} : { expiresAt: fields.expiresAt })
    })
    const pages = [
      [grant("1", { agent: "claude_ai" }), grant("2", { agent: "cursor", expiresAt: now + 59 })],
      [],
      [grant("3"), grant("4", { agent: "chatgpt", expiresAt: now + 60 })]
    ]
    const asked: Array<string | undefined> = []
    const found = await Effect.runPromise(
      agentsOfGrants(
        {
          listUserGrants: (_user, options) => {
            asked.push(options?.cursor)
            const page = Number(options?.cursor ?? 0)
            return Promise.resolve({
              items: pages[page]!,
              ...(page + 1 < pages.length ? { cursor: String(page + 1) } : {})
            })
          }
        },
        "u"
      )
    )
    expect(asked).toEqual([undefined, "1", "2"])
    expect(found.map(({ agent }) => agent)).toEqual(["claude_ai", "chatgpt"])
    expect(DateTime.toEpochMillis(found[0]!.createdAt)).toBe((now - 100) * 1000)
  })
})
