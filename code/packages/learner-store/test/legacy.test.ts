import { DatabaseSync } from "node:sqlite"
import { describe, expect, it } from "vitest"
import { Schema } from "effect"
import { Principal } from "@tutor/core"
import { ladderNext } from "@tutor/scheduler"
import { LearnerEngine } from "../src/engine.ts"
import { inProcessStore } from "../src/inProcess.ts"
import { makeLegacyLane } from "../src/legacyLane.ts"
import { nodeSql } from "./nodeSql.ts"

const principal = Schema.decodeUnknownSync(Principal)({
  learnerId: "lrn_1", tokenId: "tok_1", client: "personal", agent: "cursor", scopes: ["tutor:write"], timeZone: "UTC"
})

const post = (body: unknown, session?: string) =>
  new Request("https://mcp.example/mcp", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      "mcp-protocol-version": "2025-11-25",
      ...(session ? { "mcp-session-id": session } : {})
    },
    body: JSON.stringify(body)
  })

const json = async (res: Response) => {
  const text = await res.text()
  if (text.startsWith("event:") || text.startsWith("data:")) {
    const line = text.split("\n").find((l) => l.startsWith("data:"))!
    return JSON.parse(line.slice(5))
  }
  return text ? JSON.parse(text) : null
}

describe("legacy MCP lane (2025-11-25)", () => {
  it("opens a session, lists tools and records a course", async () => {
    const engine = new LearnerEngine(nodeSql(new DatabaseSync(":memory:")), { schedule: ladderNext, newId: () => crypto.randomUUID() })
    const store = inProcessStore(engine, principal)
    const lane = makeLegacyLane()
    try {
      const init = await lane.handle(post({
        jsonrpc: "2.0", id: 1, method: "initialize",
        params: { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "test", version: "1" } }
      }), principal, store)
      expect(init.status).toBe(200)
      const session = init.headers.get("mcp-session-id")!
      expect(session).toBeTruthy()
      expect((await json(init)).result.protocolVersion).toBe("2025-11-25")

      await lane.handle(post({ jsonrpc: "2.0", method: "notifications/initialized" }, session), principal, store)
      const list = await json(await lane.handle(post({ jsonrpc: "2.0", id: 2, method: "tools/list" }, session), principal, store))
      expect(list.result.tools.map((t: any) => t.name)).toContain("record_check")

      const created = await json(await lane.handle(post({
        jsonrpc: "2.0", id: 3, method: "tools/call",
        params: { name: "create_course", arguments: { eventId: crypto.randomUUID(), courseId: "logic", title: "Logic", skills: [{ id: "and", name: "And", prerequisites: [] }] } }
      }, session), principal, store))
      expect(created.result.isError).toBe(false)

      const lost = await lane.handle(post({ jsonrpc: "2.0", id: 4, method: "tools/list" }, "gone"), principal, store)
      expect(lost.status).toBe(404)
    } finally {
      await lane.dispose()
    }
  })
})
