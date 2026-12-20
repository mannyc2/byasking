import { expect, it } from "@effect/vitest"
import { Effect, Layer, Schema } from "effect"
import { McpProtocol, McpSchema, McpServer, McpTest, Tool, Toolkit } from "effect/ai"
import { TestClock } from "effect/testing"
import { ClientInteraction, CurrentPrincipal, type Principal } from "@tutor/core"
import { ElicitationUnsupported, LearnerId, TokenId } from "@tutor/domain"
import { describe } from "vitest"
import { InteractionMiddleware } from "../src/mcp/clientInteraction.ts"
import { ConfigTest, CryptoTest } from "./support/harness.ts"

const Confirm = Schema.Struct({ confirm: Schema.Boolean })
const Asking = Schema.Union([McpSchema.InputRequired, ElicitationUnsupported])

const tools = Toolkit.make(
  Tool.make("delete_course", {
    parameters: Schema.Struct({ courseId: Schema.String }),
    success: Schema.Struct({ outcome: Schema.String }),
    failure: Asking,
    dependencies: [ClientInteraction]
  }),
  Tool.make("add_key", {
    success: Schema.Struct({ outcome: Schema.String }),
    failure: Asking,
    dependencies: [ClientInteraction]
  })
)
const handlers = tools.toLayer({
  delete_course: Effect.fnUntraced(function* ({ courseId }) {
    const answer = yield* (yield* ClientInteraction).askForm({
      key: "delete_course",
      message: `Delete ${courseId}?`,
      state: courseId,
      schema: Confirm,
      firstParty: { confirm: true }
    })
    return { outcome: answer._tag === "Accepted" ? `confirm=${answer.value.confirm}` : answer._tag }
  }),
  add_key: Effect.fnUntraced(function* () {
    const answer = yield* (yield* ClientInteraction).askUrl({
      key: "add_key",
      message: "Add your key on the Settings page.",
      url: "https://tutor.test/settings"
    })
    return { outcome: answer._tag }
  })
})

/** A client on the stateless protocol, calling as one learner. */
const clientFor = (
  learnerId: string,
  capabilities: Parameters<typeof McpSchema.ClientCapabilities.make>[0] = { elicitation: { form: {}, url: {} } }
) => {
  const principal: Principal = {
    learnerId: LearnerId.make(learnerId),
    tokenId: TokenId.make("tok_1"),
    client: "personal",
    agent: "claude_code",
    scopes: ["tutor:read", "tutor:write"],
    jurisdiction: "g"
  }
  const caller = McpServer.middleware<{ provides: CurrentPrincipal }>()((effect) =>
    Effect.provideService(effect, CurrentPrincipal, principal)
  )
  const registrations = McpServer.toolkit(tools).pipe(
    Layer.provide(handlers),
    Layer.provide(InteractionMiddleware.combine(caller).layer)
  )
  return McpTest.makeClient(registrations, {
    protocols: [McpProtocol.v2026_07_28],
    clientCapabilities: McpSchema.ClientCapabilities.make(capabilities)
  })
}

const TestServices = Layer.merge(ConfigTest(), CryptoTest)
const course = { name: "delete_course", arguments: { courseId: "logic" } }
const accept = { delete_course: { action: "accept", content: { confirm: true } } }
const outcomeOf = (result: McpSchema.CallToolResult) => (result.structuredContent as any)?.outcome

type TestClient = Effect.Success<ReturnType<typeof clientFor>>
/** A call that comes back with a question instead of a result. */
const asked = Effect.fnUntraced(function* (client: TestClient, call: Parameters<TestClient["callTool"]>[0] = course) {
  const paused = yield* Effect.flip(client.callTool(call))
  if (!(paused instanceof McpSchema.InputRequired)) return yield* Effect.die(paused)
  return { inputRequests: paused.inputRequests!, requestState: paused.requestState! }
})
/** Flips one character in the middle, where every bit counts. */
const tamper = (text: string) => {
  const at = Math.floor(text.length / 2)
  return text.slice(0, at) + (text[at] === "A" ? "B" : "A") + text.slice(at + 1)
}

describe("ClientInteraction.mcpStateless", () => {
  it.effect("round 1 asks with the form and a signed state, and the tool does nothing else", () =>
    Effect.gen(function* () {
      const { inputRequests, requestState } = yield* asked(yield* clientFor("lrn_ada"))
      expect(inputRequests.delete_course).toMatchObject({
        method: "elicitation/create",
        params: {
          mode: "form",
          message: "Delete logic?",
          requestedSchema: { type: "object", properties: { confirm: { type: "boolean" } }, required: ["confirm"] }
        }
      })
      expect(requestState).toMatch(/^[\w-]+\.[\w-]+$/)
    }).pipe(Effect.provide(TestServices))
  )

  it.effect("round 2 takes the learner's answer: yes, no, or closed", () =>
    Effect.gen(function* () {
      const client = yield* clientFor("lrn_ada")
      const { requestState } = yield* asked(client)
      const answered = (response: Record<string, unknown>) =>
        Effect.map(client.callTool({ ...course, inputResponses: { delete_course: response }, requestState }), outcomeOf)
      expect(yield* answered({ action: "accept", content: { confirm: true } })).toBe("confirm=true")
      expect(yield* answered({ action: "accept", content: { confirm: false } })).toBe("confirm=false")
      expect(yield* answered({ action: "decline" })).toBe("Declined")
      expect(yield* answered({ action: "cancel" })).toBe("Cancelled")
    }).pipe(Effect.provide(TestServices))
  )

  it.effect("asks again for an answer with a tampered, foreign or missing state", () =>
    Effect.gen(function* () {
      const client = yield* clientFor("lrn_ada")
      const { requestState } = yield* asked(client)
      const [payload, tag] = requestState.split(".") as [string, string]
      const bob = yield* asked(yield* clientFor("lrn_bob"))
      const otherCourse = yield* asked(client, { name: "delete_course", arguments: { courseId: "ethics" } })
      const refused = {
        "tampered payload": { requestState: `${tamper(payload)}.${tag}` },
        "tampered signature": { requestState: `${payload}.${tamper(tag)}` },
        "no signature": { requestState: payload },
        "not a state": { requestState: "hello" },
        "something after the signature": { requestState: `${requestState}.${tag}` },
        "another learner's": { requestState: bob.requestState },
        "another course's": { requestState: otherCourse.requestState },
        missing: {}
      }
      for (const [why, state] of Object.entries(refused)) {
        const again = yield* asked(client, { ...course, inputResponses: accept, ...state })
        expect(Object.keys(again.inputRequests), why).toEqual(["delete_course"])
      }
    }).pipe(Effect.provide(TestServices))
  )

  it.effect("asks again once the question is 15 minutes old", () =>
    Effect.gen(function* () {
      const client = yield* clientFor("lrn_ada")
      const { requestState } = yield* asked(client)
      const answer = { ...course, inputResponses: accept, requestState }
      yield* TestClock.adjust("14 minutes")
      expect(outcomeOf(yield* client.callTool(answer))).toBe("confirm=true")
      yield* TestClock.adjust("1 minute")
      expect((yield* asked(client, answer)).requestState).not.toBe(requestState)
    }).pipe(Effect.provide(TestServices))
  )

  it.effect("asks again when the answer doesn't fit the form", () =>
    Effect.gen(function* () {
      const client = yield* clientFor("lrn_ada")
      const { requestState } = yield* asked(client)
      const again = yield* asked(client, {
        ...course,
        requestState,
        inputResponses: { delete_course: { action: "accept", content: { confirm: "maybe" } } }
      })
      expect(Object.keys(again.inputRequests)).toEqual(["delete_course"])
    }).pipe(Effect.provide(TestServices))
  )

  it.effect("sends the learner to a page when the client can open links", () =>
    Effect.gen(function* () {
      const client = yield* clientFor("lrn_ada", { elicitation: { url: {} } })
      const { inputRequests, requestState } = yield* asked(client, { name: "add_key", arguments: {} })
      expect(inputRequests.add_key!.params).toMatchObject({ mode: "url", url: "https://tutor.test/settings" })
      const done = yield* client.callTool({
        name: "add_key",
        arguments: {},
        requestState,
        inputResponses: { add_key: { action: "accept" } }
      })
      expect(outcomeOf(done)).toBe("Accepted")
    }).pipe(Effect.provide(TestServices))
  )

  it.effect("fails with ElicitationUnsupported and a way forward when the client can't ask", () =>
    Effect.gen(function* () {
      const none = yield* (yield* clientFor("lrn_ada", {})).callTool(course)
      expect(none.isError).toBe(true)
      expect(JSON.stringify(none.content)).toContain("It didn't declare form elicitation.")
      const formsOnly = yield* (yield* clientFor("lrn_ada", { elicitation: {} })).callTool({
        name: "add_key",
        arguments: {}
      })
      expect(formsOnly.isError).toBe(true)
      expect(JSON.stringify(formsOnly.content)).toContain("It didn't declare url elicitation.")
    }).pipe(Effect.provide(TestServices))
  )
})
