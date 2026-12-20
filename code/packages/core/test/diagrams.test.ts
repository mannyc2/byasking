import { describe, expect, it } from "@effect/vitest"
import { Effect, Layer, Result, Schema } from "effect"
import { McpProtocol, McpSchema, McpServer, McpTest, Tool } from "effect/ai"
import { HttpRouter, HttpServer } from "effect/http"
import { HttpApiTest, OpenApi } from "effect/http-api"
import * as Patch from "@effect-diagram/doc/Patch"
import * as Types from "@effect-diagram/types/Types"
import { serveHttpApi, toHttpApi, toToolkit } from "@tutor/capability"
import { CourseId, SessionHandle, SkillId } from "@tutor/domain"
import { DiagramCheckReport } from "@tutor/diagram/types"
import { DiagramCapabilities, diagramHttpContracts, diagramToolContracts } from "../src/capabilities/diagrams.ts"
import {
  apiContracts,
  ClientInteraction,
  CreateCourse,
  CurrentPrincipal,
  DecodeErrors,
  HttpCapabilities,
  LearnerStore,
  LearnerStoreLive,
  type Principal,
  RequireScope
} from "../src/index.ts"
import { DiagramStore } from "../src/ports/DiagramStore.ts"
import { MemoryTx } from "./memoryStore.ts"
import { AppServices, everything, newCourse, principal, requestServices, uuid } from "./world.ts"

const DiagramTools = toToolkit(diagramToolContracts)

/** One learner's store and diagrams on the same in-memory journal. */
const learner = (caller: Principal) =>
  Layer.mergeAll(LearnerStoreLive, DiagramStore.inMemory).pipe(
    Layer.provideMerge(MemoryTx(caller)),
    Layer.provideMerge(Layer.succeed(CurrentPrincipal, caller))
  )

/** A learner with the logic course and an open session, and an MCP client on the diagram tools only. */
const tutoring = Effect.gen(function* () {
  const services = yield* Layer.build(learner(everything))
  const store = yield* Effect.provideContext(Effect.service(LearnerStore), services)
  yield* store.createCourse(yield* Schema.decodeEffect(CreateCourse)(newCourse))
  const { sessionId } = yield* store.startSession({ eventId: uuid(2), courseId: CourseId.make("logic") })
  const PerRequest = McpServer.middleware<{ provides: DiagramStore }>()((effect) =>
    Effect.provideContext(effect, services)
  )
  const client = yield* McpTest.makeClient(
    McpServer.toolkit(DiagramTools.toolkit).pipe(
      Layer.provide(DiagramTools.layer),
      Layer.provide(DiagramCapabilities),
      Layer.provide(PerRequest.layer)
    ),
    {
      protocols: [McpProtocol.v2026_07_28],
      clientInfo: { name: "test-client", version: "1.2.3" },
      clientCapabilities: new McpSchema.ClientCapabilities({})
    }
  )
  const call = (name: string, args: Record<string, unknown> = {}) => client.callTool({ name, arguments: args })
  return { call, sessionId, client }
})

const tagOf = (result: McpSchema.CallToolResult) => result._meta?.[McpSchema.TOOL_ERROR_META_KEY]
const text = (result: McpSchema.CallToolResult) =>
  result.content.map((part) => (part.type === "text" ? part.text : part.type)).join("\n")
const reportOf = (result: McpSchema.CallToolResult) =>
  Schema.decodeUnknownSync(DiagramCheckReport)(result.structuredContent)

const flowchart = {
  title: "Proof",
  nodes: [
    { id: "a", label: "Start" },
    { id: "b", label: "End" }
  ],
  edges: [{ from: "a", to: "b" }]
}
const broken = {
  nodes: [
    { id: "a", label: "A" },
    { id: "a", label: "B" }
  ],
  edges: [{ from: "a", to: "zz" }]
}
const sequence = "sequenceDiagram\n  Browser->>Server: GET /\n  Server-->>Browser: 200 OK"

describe("guide_diagram", () => {
  it.effect("ranks the types for a need, and teaches one with an example that checks clean", () =>
    Effect.gen(function* () {
      const { call } = yield* tutoring
      const ranked = (yield* call("guide_diagram", { need: "the order of messages between a browser and a server" }))
        .structuredContent
      expect(ranked).toMatchObject({ detail: null, advice: expect.stringContaining("guide_diagram") })
      const { types } = yield* Schema.decodeUnknownEffect(
        Schema.Struct({ types: Schema.Array(Schema.Struct({ type: Schema.String })) })
      )(ranked)
      expect(types.map((t) => t.type)).toContain("sequence")

      const all = (yield* call("guide_diagram")).structuredContent
      expect(all).toMatchObject({ types: expect.arrayContaining([expect.objectContaining({ type: "gitgraph" })]) })

      const taught = yield* call("guide_diagram", { type: "flowchart" })
      expect(taught.structuredContent).toMatchObject({
        advice: expect.stringContaining("check_diagram"),
        types: [{ type: "flowchart" }],
        detail: {
          type: "flowchart",
          example: { mermaid: expect.stringContaining("flowchart") },
          codes: expect.arrayContaining([expect.objectContaining({ code: "dangling-ref" })])
        }
      })
      const { detail } = yield* Schema.decodeUnknownEffect(
        Schema.Struct({
          detail: Schema.Struct({ example: Schema.Struct({ model: Schema.Unknown, mermaid: Schema.String }) })
        })
      )(taught.structuredContent)
      const { example } = detail
      expect(
        reportOf(yield* call("check_diagram", { source: { _tag: "Model", type: "flowchart", model: example.model } }))
          .ok
      ).toBe(true)
      expect(reportOf(yield* call("check_diagram", { source: { _tag: "Mermaid", text: example.mermaid } })).ok).toBe(
        true
      )
    }).pipe(Effect.scoped)
  )
})

describe("check_diagram", () => {
  it.effect("reports a broken flowchart's mistakes with fixes that make it whole", () =>
    Effect.gen(function* () {
      const { call } = yield* tutoring
      const result = yield* call("check_diagram", { source: { _tag: "Model", type: "flowchart", model: broken } })
      expect(result.isError).toBeFalsy()
      const report = reportOf(result)
      expect(report).toMatchObject({ ok: false, type: "flowchart" })
      expect(report.problems.map((p) => p.code)).toEqual(expect.arrayContaining(["duplicate-id", "dangling-ref"]))
      const fixes = yield* Schema.decodeUnknownEffect(Patch.Patch)(
        report.problems.flatMap((problem) => problem.fix ?? [])
      )
      expect(fixes.length).toBeGreaterThan(0)
      const fixed = Result.getOrThrow(Patch.applyUnknown(Types.byFolder.flowchart.mermaid.diagram)(broken, fixes))
      const again = reportOf(
        yield* call("check_diagram", { source: { _tag: "Model", type: "flowchart", model: fixed } })
      )
      expect(again).toMatchObject({ ok: true, type: "flowchart" })
      expect(again.outline[0]?.depth).toBe(0)
    }).pipe(Effect.scoped)
  )

  it.effect("reads text that is no diagram as a problem, not a failed call", () =>
    Effect.gen(function* () {
      const { call } = yield* tutoring
      const result = yield* call("check_diagram", { source: { _tag: "Mermaid", text: "notadiagram\n x" } })
      expect(result.isError).toBeFalsy()
      expect(reportOf(result)).toMatchObject({ ok: false, type: null, outline: [] })
      expect(reportOf(result).problems.length).toBeGreaterThan(0)
    }).pipe(Effect.scoped)
  )
})

describe("show_diagram", () => {
  it.effect("shows a Mermaid sequence diagram in one short line, and refuses a broken one with its fixes", () =>
    Effect.gen(function* () {
      const { call, sessionId } = yield* tutoring
      const base = { sessionId, courseId: "logic", skillId: "tables" }
      const shown = yield* call("show_diagram", {
        ...base,
        eventId: uuid(10),
        source: { _tag: "Mermaid", text: sequence }
      })
      expect(shown.structuredContent).toMatchObject({ diagramId: `dgm_${uuid(10)}`, revision: 1, type: "sequence" })
      expect(text(shown)).toMatch(new RegExp(`^Showed sequence ".+" as dgm_${uuid(10)} at revision 1: `))

      const refused = yield* call("show_diagram", {
        ...base,
        eventId: uuid(11),
        source: { _tag: "Model", type: "flowchart", model: broken }
      })
      expect(tagOf(refused)).toEqual({ kind: "failure", tag: "DiagramRejected" })
      expect(text(refused)).toContain("Fix: apply each problem's fix")
      expect(text(refused)).toContain("(fix: ")

      const elsewhere = yield* call("show_diagram", {
        ...base,
        skillId: "nope",
        eventId: uuid(12),
        source: { _tag: "Mermaid", text: sequence }
      })
      expect(tagOf(elsewhere)).toEqual({ kind: "failure", tag: "UnknownSkill" })
    }).pipe(Effect.scoped)
  )
})

describe("patch_diagram and record_board_action", () => {
  it.effect("patch a revision with its undo, refuse a stale one, and record what the learner picked", () =>
    Effect.gen(function* () {
      const { call, sessionId } = yield* tutoring
      const base = { sessionId, courseId: "logic", skillId: "tables" }
      const source = { _tag: "Model", type: "flowchart", model: flowchart }
      yield* call("show_diagram", { ...base, eventId: uuid(10), source })
      const diagramId = `dgm_${uuid(10)}`
      const rename = [{ op: "replace", path: "/nodes/b/label", value: "Finish" }]

      const patched = yield* call("patch_diagram", {
        eventId: uuid(11),
        sessionId,
        diagramId,
        expectedRevision: 1,
        patch: rename
      })
      expect(patched.structuredContent).toMatchObject({ diagramId, revision: 2, warnings: [] })
      expect(patched.structuredContent).toMatchObject({ undo: [{ op: "replace", value: "End" }] })
      expect(text(patched)).toBe(`Patched ${diagramId} to revision 2; undo has 1 operation(s).`)

      const stale = yield* call("patch_diagram", {
        eventId: uuid(12),
        sessionId,
        diagramId,
        expectedRevision: 1,
        patch: rename
      })
      expect(tagOf(stale)).toEqual({ kind: "failure", tag: "StaleDiagramRevision" })
      expect(text(stale)).toContain("is at revision 2, not 1")

      const dangling = [{ op: "add", path: "/edges/-", value: { from: "a", to: "zz" } }]
      const rejected = yield* call("patch_diagram", {
        eventId: uuid(13),
        sessionId,
        diagramId,
        expectedRevision: 2,
        patch: dangling
      })
      expect(tagOf(rejected)).toEqual({ kind: "failure", tag: "DiagramRejected" })

      const read = yield* call("get_diagram", { diagramId, format: "svg" })
      expect(read.structuredContent).toMatchObject({ revision: 2, body: { version: 3, type: "flowchart" } })
      expect(JSON.stringify(read.structuredContent)).toContain("Finish")
      const { svg } = yield* Schema.decodeUnknownEffect(Schema.Struct({ svg: Schema.String }))(read.structuredContent)
      expect(svg).toMatch(/^<svg/)

      const action = { kind: "select", part: "nodes/a", picked: ["nodes/a", "edges/a->b"] }
      const recorded = yield* call("record_board_action", {
        eventId: uuid(14),
        sessionId,
        diagramId,
        revision: 2,
        action
      })
      expect(recorded.structuredContent).toEqual({
        eventId: uuid(14),
        diagramId,
        revision: 2,
        picked: ["nodes/a", "edges/a->b"]
      })
      expect(text(recorded)).toBe(`Recorded the learner's pick of nodes/a, edges/a->b. answerRef: ${uuid(14)}.`)
      const pressed = yield* call("record_board_action", {
        eventId: uuid(15),
        sessionId,
        diagramId,
        revision: 1,
        action: { kind: "press", part: "nodes/b", picked: [] }
      })
      expect(pressed.structuredContent).toMatchObject({ revision: 1, picked: ["nodes/b"] })

      const missing = { kind: "select", part: "nodes/zz", picked: ["nodes/zz"] }
      const refused = yield* call("record_board_action", {
        eventId: uuid(16),
        sessionId,
        diagramId,
        revision: 2,
        action: missing
      })
      expect(tagOf(refused)).toEqual({ kind: "failure", tag: "InvalidBoardAction" })
      const ahead = yield* call("record_board_action", { eventId: uuid(17), sessionId, diagramId, revision: 3, action })
      expect(tagOf(ahead)).toEqual({ kind: "failure", tag: "InvalidBoardAction" })
      const unknown = yield* call("get_diagram", { diagramId: "dgm_none" })
      expect(tagOf(unknown)).toEqual({ kind: "failure", tag: "UnknownDiagram" })
    }).pipe(Effect.scoped)
  )

  it.effect("list a course's diagrams, or one skill's", () =>
    Effect.gen(function* () {
      const { call, sessionId } = yield* tutoring
      const show = (n: number, skillId: string) =>
        call("show_diagram", {
          eventId: uuid(n),
          sessionId,
          courseId: "logic",
          skillId,
          source: { _tag: "Mermaid", text: sequence }
        })
      yield* show(10, "tables")
      yield* show(11, "proofs")
      const listed = (yield* call("list_diagrams", { courseId: "logic" })).structuredContent
      expect(listed).toMatchObject({
        diagrams: [
          { diagramId: `dgm_${uuid(11)}`, skillId: "proofs", type: "sequence" },
          { diagramId: `dgm_${uuid(10)}` }
        ]
      })
      expect((yield* call("list_diagrams", { courseId: "logic", skillId: "tables" })).structuredContent).toMatchObject({
        diagrams: [{ diagramId: `dgm_${uuid(10)}` }]
      })
    }).pipe(Effect.scoped)
  )
})

const groups = {
  ...apiContracts,
  read: [...apiContracts.read, ...diagramHttpContracts.read],
  write: [...apiContracts.write, ...diagramHttpContracts.write]
} as const
const DiagramApi = toHttpApi(groups, { decodeErrors: DecodeErrors, authorize: RequireScope })

/** The API with the diagram endpoints, served by the real capabilities as one signed-in caller. */
const serving = (caller: Principal) => {
  const services = Layer.mergeAll(
    requestServices(caller),
    DiagramStore.inMemory.pipe(Layer.provide(MemoryTx(caller))),
    ClientInteraction.firstParty
  )
  const PerRequest = HttpRouter.middleware<{ provides: Layer.Success<typeof services> }>()(
    Effect.map(Layer.build(services), (services) => (answer) => Effect.provideContext(answer, services))
  )
  return serveHttpApi(DiagramApi, groups).pipe(
    Layer.provideMerge(Layer.mergeAll(DecodeErrors.layer, RequireScope.layer)),
    Layer.provide(Layer.mergeAll(HttpCapabilities, DiagramCapabilities)),
    Layer.provide(AppServices),
    Layer.provideMerge(PerRequest.layer),
    Layer.provideMerge(HttpServer.layerServices)
  )
}

describe("the surfaces", () => {
  it("project every diagram tool as an MCP tool with an object input", () => {
    expect(DiagramTools.tools.map((tool) => tool.name)).toEqual([
      "guide_diagram",
      "check_diagram",
      "show_diagram",
      "patch_diagram",
      "record_board_action",
      "get_diagram",
      "list_diagrams"
    ])
    for (const tool of DiagramTools.tools) expect(Tool.getJsonSchema(tool)).toMatchObject({ type: "object" })
  })

  it("project the diagram endpoints beside the API's own, each path once", () => {
    const paths = Object.keys(OpenApi.fromApi(DiagramApi).paths)
    expect(paths).toEqual(
      expect.arrayContaining([
        "/api/diagram-guide",
        "/api/diagram-checks",
        "/api/diagram",
        "/api/diagrams",
        "/api/diagram-patches",
        "/api/board-actions"
      ])
    )
    expect(new Set(paths).size).toBe(paths.length)
  })

  it.effect("answer over the typed HTTP client, holding readers to their scope", () =>
    Effect.gen(function* () {
      const { read, write } = yield* HttpApiTest.groups(DiagramApi, ["read", "write"])
      const guide = yield* read.guide_diagram({ query: { type: "sequence" } })
      expect(guide.detail?.type).toBe("sequence")
      const report = yield* read.check_diagram({ payload: { source: { _tag: "Mermaid", text: sequence } } })
      expect(report).toMatchObject({ ok: true, type: "sequence" })
      const payload = {
        eventId: uuid(10),
        sessionId: SessionHandle.make("s_none"),
        courseId: CourseId.make("logic"),
        skillId: SkillId.make("tables"),
        source: { _tag: "Mermaid", text: sequence } as const
      }
      expect(yield* Effect.flip(write.show_diagram({ payload }))).toMatchObject({
        _tag: "ScopeMissing",
        needed: "tutor:write"
      })
    }).pipe(Effect.provide(serving(principal(["tutor:read"]))))
  )
})
