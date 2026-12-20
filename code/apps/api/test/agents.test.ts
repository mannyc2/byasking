import { afterAll, describe, expect, it } from "vitest"
import { agentOf } from "./support/agent.ts"
import { makeTestApp, ORIGIN } from "./support/harness.ts"

const app = makeTestApp()
const agent = agentOf(app)
afterAll(() => app.dispose())

const agentsOf = async (user: string) => {
  const res = await app.call("/api/agents", { headers: { cookie: `test_session=${user}` } })
  expect(res.status).toBe(200)
  const { address, agents } = await res.json<{ address: string; agents: ReadonlyArray<string> }>()
  expect(address).toBe(`${ORIGIN}/mcp`)
  return agents
}

describe("/api/agents", () => {
  it("names the agents that can reach the learner's courses, and drops one that is cut off", async () => {
    expect(await agentsOf("ada")).toEqual([])

    await agent.connect("ada", "tutor:read tutor:write")
    const laptop = await agent.personalToken("ada")
    expect(await agentsOf("ada")).toEqual(["claude_ai", "claude_code"])
    expect(await agentsOf("bob")).toEqual([])

    await laptop.revoke()
    expect(await agentsOf("ada")).toEqual(["claude_ai"])
  })

  it("refuses a signed-out page and another site", async () => {
    expect((await app.call("/api/agents")).status).toBe(401)
    const elsewhere = { cookie: "test_session=ada", origin: "https://evil.test" }
    expect((await app.call("/api/agents", { headers: elsewhere })).status).toBe(403)
  })
})
