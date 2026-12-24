import { expect } from "vitest"
import type { Person, Stack } from "../../src/harness.ts"
import { connectorOf } from "../../../api/test/support/connector.ts"

export { ev, PROTOCOL } from "../../../api/test/support/connector.ts"

/** An agent talking to the stack the way Claude does, and one with a token of its own. */
export const agentOf = ({ call, page }: Stack) => {
  const connector = connectorOf(call)
  /** Calls a tool that must succeed, and answers what it says. */
  const ok = async (token: string, name: string, args: Record<string, unknown> = {}) => {
    const result = await connector.tool(token, name, args)
    expect(result.isError, JSON.stringify(result)).toBeFalsy()
    return result.structuredContent
  }

  /** A personal token for Claude Code, minted on the settings page as the learner would. */
  const personalToken = async (who: Person, agent = "claude_code") => {
    const minted = await page(who, "/api/tokens", {
      method: "POST",
      body: { name: "Laptop", agent, scopes: ["tutor:read", "tutor:write"] }
    })
    expect(minted.status, JSON.stringify(minted.json)).toBe(201)
    return minted.json as { token: string; tokenId: string; prefix: string; lastFour: string }
  }

  return { ...connector, ok, personalToken }
}
