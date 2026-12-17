import { DatabaseSync } from "node:sqlite"
import { describe, expect, it } from "@effect/vitest"
import { Effect, Layer, Schema } from "effect"
import { McpProtocol, McpServer, McpTest } from "effect/ai"
import { CurrentPrincipal, LearnerStore, Principal, TutorRegistrations } from "@tutor/core"
import { ladderNext } from "@tutor/scheduler"
import { LearnerEngine } from "../src/engine.ts"
import { inProcessStore } from "../src/inProcess.ts"
import { nodeSql } from "./nodeSql.ts"

const principal = (scopes: ReadonlyArray<string>) =>
  Schema.decodeUnknownSync(Principal)({
    learnerId: "lrn_1",
    tokenId: "tok_1",
    client: "personal",
    agent: "claude_code",
    scopes,
    timeZone: "UTC"
  })

// Stands in for the router: in production HttpRouter middleware provides these after the bearer token checks out.
const asCaller = (p: Principal, engine: LearnerEngine) =>
  McpServer.middleware<{ provides: CurrentPrincipal | LearnerStore }>()((effect) =>
    effect.pipe(
      Effect.provideService(CurrentPrincipal, p),
      Effect.provideService(LearnerStore, inProcessStore(engine, p))
    ), { global: true })

const newEngine = () =>
  new LearnerEngine(nodeSql(new DatabaseSync(":memory:")), { schedule: ladderNext, newId: () => crypto.randomUUID() })

const client = (scopes: ReadonlyArray<string>, engine = newEngine()) => {
  const p = principal(scopes)
  return McpTest.makeClient(TutorRegistrations.pipe(Layer.provide(asCaller(p, engine))) as any, {
    protocols: [McpProtocol.v2026_07_28]
  }) as Effect.Effect<any, never, import("effect").Scope.Scope>
}

describe("MCP surface", () => {
  it.effect("lists every M0 tool to a write token, with annotations", () =>
    Effect.gen(function*() {
      const c = yield* client(["tutor:write"])
      const { tools } = yield* c.listTools({})
      expect(tools.map((t: any) => t.name)).toEqual([
        "whoami", "list_courses", "get_course", "get_due_reviews", "get_skill_history",
        "create_course", "start_session", "record_check", "request_level_change", "note_misconception", "show_beat",
        "read_answer", "end_session"
      ])
      const record = tools.find((t: any) => t.name === "record_check")
      expect(record.annotations).toMatchObject({ readOnlyHint: false, idempotentHint: true, destructiveHint: false })
    }).pipe(Effect.scoped) as Effect.Effect<void, unknown>)

  it.effect("hides write tools from a read-only token and refuses calls to them", () =>
    Effect.gen(function*() {
      const c = yield* client(["tutor:read"])
      const { tools } = yield* c.listTools({})
      expect(tools.map((t: any) => t.name)).toEqual([
        "whoami", "list_courses", "get_course", "get_due_reviews", "get_skill_history", "read_answer"
      ])
      const refused = yield* Effect.exit(c.callTool({ name: "create_course", arguments: {} }))
      expect(refused._tag).toBe("Failure")
    }).pipe(Effect.scoped) as Effect.Effect<void, unknown>)

  it.effect("runs a course end to end and explains failures in words", () =>
    Effect.gen(function*() {
      const c = yield* client(["tutor:write"])
      const created = yield* c.callTool({
        name: "create_course",
        arguments: {
          eventId: crypto.randomUUID(),
          courseId: "logic",
          title: "Logic",
          skills: [{ id: "and", name: "And", prerequisites: [] }]
        }
      })
      expect(created.isError).toBe(false)
      expect(created.structuredContent).toMatchObject({ courseId: "logic", nextSkill: { skillId: "and" } })
      const unknown = yield* c.callTool({ name: "get_course", arguments: { courseId: "nope" } })
      expect(unknown.isError).toBe(true)
      expect(JSON.stringify(unknown.content)).toContain("Fix: call list_courses")
      const bad = yield* c.callTool({ name: "record_check", arguments: { eventId: "not-a-uuid" } })
      expect(bad.isError).toBe(true)
      const who = yield* c.callTool({ name: "whoami", arguments: {} })
      expect(who.structuredContent).toMatchObject({ learnerId: "lrn_1", scopes: ["tutor:write"] })
    }).pipe(Effect.scoped) as Effect.Effect<void, unknown>)

  it.effect("serves the skill and its prompt fallback", () =>
    Effect.gen(function*() {
      const c = yield* client(["tutor:read"])
      const prompt = yield* c.getPrompt({ name: "tutor", arguments: {} })
      expect(JSON.stringify(prompt.messages)).toContain("record_check")
      const skill = yield* c.readResource({ uri: "skill://socratic-tutor/SKILL.md" })
      expect(skill.contents[0].text).toContain("name: socratic-tutor")
    }).pipe(Effect.scoped) as Effect.Effect<void, unknown>)
})
