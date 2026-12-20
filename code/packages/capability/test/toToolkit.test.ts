import { describe, expect, expectTypeOf, it } from "@effect/vitest"
import { Effect, Layer } from "effect"
import { McpProtocol, McpSchema, McpServer, McpTest, Tool } from "effect/ai"
import { Caller, dropNote, type Missing, Notes, question, readNote, Tools } from "./fixtures.ts"

const AsAnn = McpServer.middleware<{ provides: Caller }>()((effect) =>
  Effect.provideService(effect, Caller, { name: "ann" })
)
const makeClient = McpTest.makeClient(
  McpServer.toolkit(Tools.toolkit).pipe(Layer.provide(AsAnn.layer), Layer.provide(Tools.layer), Layer.provide(Notes)),
  {
    protocols: [McpProtocol.v2026_07_28],
    clientCapabilities: new McpSchema.ClientCapabilities({ elicitation: { form: {} } })
  }
)
const call = (name: string, args: Record<string, unknown>) =>
  Effect.flatMap(makeClient, (client) => client.callTool({ name, arguments: args }))

describe("toToolkit", () => {
  it.effect("lists contracts as tools, with their annotations and _meta", () =>
    Effect.gen(function* () {
      const { tools } = yield* (yield* makeClient).listTools()
      expect(tools.map((t) => t.name)).toEqual(["read_note", "drop_note", "count_jobs"])
      expect(tools[0]).toMatchObject({
        title: "Read a note",
        annotations: { readOnlyHint: true, destructiveHint: false },
        _meta: { "ui/resourceUri": "ui://note" },
        inputSchema: { type: "object", required: ["id"] }
      })
      expect(tools[2]?.inputSchema).toMatchObject({ type: "object" })
      // A tool with no _meta of its own lists without one, rather than with an empty one.
      expect(tools[2]).not.toHaveProperty("_meta")
      expect(tools[1]?.annotations).toMatchObject({ readOnlyHint: false, destructiveHint: true })
    }).pipe(Effect.scoped)
  )

  it.effect("gives the model toModelOutput's words and the client the whole result", () =>
    Effect.gen(function* () {
      const result = yield* call("read_note", { id: "n1" })
      expect(result.content).toMatchObject([{ type: "text", text: "note n1 of ann" }])
      expect(result.structuredContent).toEqual({ id: "n1", owner: "ann", at: 0 })
    }).pipe(Effect.scoped)
  )

  it.effect("sends a declared error's own message and tag", () =>
    Effect.gen(function* () {
      const result = yield* call("read_note", { id: "gone" })
      expect(result.isError).toBe(true)
      expect(result.content).toMatchObject([{ type: "text", text: "No note gone. Fix: list the notes first." }])
      expect(result._meta?.[McpSchema.TOOL_ERROR_META_KEY]).toEqual({ kind: "failure", tag: "Missing" })
    }).pipe(Effect.scoped)
  )

  it.effect("never sends a defect's details", () =>
    Effect.gen(function* () {
      const outcome = yield* Effect.result(call("read_note", { id: "bug" }))
      expect(JSON.stringify(outcome)).not.toContain("secret detail")
    }).pipe(Effect.scoped)
  )

  it.effect("pauses for input when a handler asks for it", () =>
    Effect.gen(function* () {
      const pause = yield* Effect.flip(call("drop_note", { id: "ask", at: 0 }))
      expect(pause).toMatchObject({ _tag: "InputRequired", requestState: question.requestState })
      expect((yield* call("drop_note", { id: "n1", at: 0 })).structuredContent).toEqual({ dropped: true })
    }).pipe(Effect.scoped)
  )

  it("keeps each contract's types", () => {
    expectTypeOf<Tool.Name<(typeof Tools.tools)[number]>>().toEqualTypeOf<"read_note" | "drop_note" | "count_jobs">()
    expectTypeOf<Tool.Failure<typeof readNote.tool>>().toEqualTypeOf<Missing>()
    expectTypeOf<Tool.Failure<typeof dropNote.tool>>().toEqualTypeOf<Missing | McpSchema.InputRequired>()
    expectTypeOf<Tool.Requirements<typeof readNote.tool>>().toEqualTypeOf<Caller>()
  })
})
