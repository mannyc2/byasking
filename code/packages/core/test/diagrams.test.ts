import { describe, expect, it } from "@effect/vitest"
import { Effect, Layer, Result, Schema } from "effect"
import { McpProtocol, McpSchema, McpServer, McpTest, Tool } from "effect/ai"
import { HttpApiTest } from "effect/http-api"
import * as Layers from "@effect-diagram/board/Layers"
import * as Patch from "@effect-diagram/doc/Patch"
import * as Types from "@effect-diagram/types/Types"
import { toToolkit } from "@tutor/capability"
import { CourseId, SessionHandle, SkillId } from "@tutor/domain"
import { makeTutorBoard } from "@tutor/diagram/board"
import { DiagramBody, DiagramCheckReport } from "@tutor/diagram/types"
import { DiagramCapabilities, diagramHttpContracts, diagramToolContracts } from "../src/capabilities/diagrams.ts"
import {
  CreateCourse,
  CurrentPrincipal,
  LearnerStore,
  LearnerStoreLive,
  type Principal,
  TutorApi
} from "../src/index.ts"
import type { DiagramStore } from "../src/ports/DiagramStore.ts"
import { MemoryDiagrams } from "./memoryDiagrams.ts"
import { MemoryTx } from "./memoryStore.ts"
import { everything, newCourse, principal, serverFor, uuid } from "./world.ts"
import { test } from "../../domain/test/effectTest.ts"

const DiagramTools = toToolkit(diagramToolContracts)

/** One learner's store and diagrams on the same in-memory journal. */
const learner = (caller: Principal) =>
  Layer.mergeAll(LearnerStoreLive, MemoryDiagrams).pipe(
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
  test("ranks the types for a need, and teaches one with an example that checks clean", function* () {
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
      reportOf(yield* call("check_diagram", { source: { _tag: "Model", type: "flowchart", model: example.model } })).ok
    ).toBe(true)
    expect(reportOf(yield* call("check_diagram", { source: { _tag: "Mermaid", text: example.mermaid } })).ok).toBe(true)
  })
})

describe("check_diagram", () => {
  test("reports a broken flowchart's mistakes with fixes that make it whole", function* () {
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
    const again = reportOf(yield* call("check_diagram", { source: { _tag: "Model", type: "flowchart", model: fixed } }))
    expect(again).toMatchObject({ ok: true, type: "flowchart" })
    expect(again.outline[0]?.depth).toBe(0)
  })

  test("reads text that is no diagram as a problem, not a failed call", function* () {
    const { call } = yield* tutoring
    const result = yield* call("check_diagram", { source: { _tag: "Mermaid", text: "notadiagram\n x" } })
    expect(result.isError).toBeFalsy()
    expect(reportOf(result)).toMatchObject({ ok: false, type: null, outline: [] })
    expect(reportOf(result).problems.length).toBeGreaterThan(0)
  })
})

describe("show_diagram", () => {
  test("shows a Mermaid sequence diagram in one short line, and refuses a broken one with its fixes", function* () {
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
  })
})

describe("a compact diagram, shown and read back", () => {
  const paradox = (mine: "learner" | "tutor") => ({
    _tag: "Simple",
    label: "What is virtue?",
    nodes: [
      { id: "said", text: "Virtue is knowledge", madeBy: "source" },
      { id: "mine", text: "No one teaches it", madeBy: mine }
    ],
    edges: [{ from: "mine", to: "said", against: true }],
    signals: { said: { link: "link1", state: "conflict" }, "mine>said": { state: "attention" } }
  })
  const shown = Effect.fn(function* (mine: "learner" | "tutor") {
    const { call, sessionId } = yield* tutoring
    const base = { eventId: uuid(10), sessionId, courseId: "logic", skillId: "tables" }
    yield* call("show_diagram", { ...base, source: paradox(mine) })
    const read = yield* call("get_diagram", { diagramId: `dgm_${uuid(10)}`, format: "svg" })
    return yield* Schema.decodeUnknownEffect(Schema.Struct({ body: DiagramBody, svg: Schema.String }))(
      read.structuredContent
    )
  })

  test("says who made each part and what it signals, and draws the learner's own as theirs", function* () {
    const { body, svg } = yield* shown("learner")
    expect(body.model).toMatchObject({
      nodes: [
        { id: "said", class: "sig-link1 sig-conflict made-source" },
        { id: "mine", class: "made-learner" }
      ],
      edges: [{ from: "mine", to: "said", head: "cross", class: "sig-attention against" }]
    })
    // Dashed means the learner's own, and only that.
    expect(svg).toContain("stroke-dasharray")
    expect((yield* shown("tutor")).svg).not.toContain("stroke-dasharray")
  })

  test("keeps what the text says as it is on the learner's board", function* () {
    const { body } = yield* shown("learner")
    const board = yield* makeTutorBoard(body.type, body.model).pipe(Effect.provide(Layers.headless))
    const reword = (id: string) => board.edit([{ op: "replace", path: `/nodes/${id}/label`, value: "Changed" }])
    expect(JSON.stringify(yield* Effect.flip(reword("said")))).toContain("is what the text says")
    yield* reword("mine")
  })
})

describe("patch_diagram and record_board_action", () => {
  test("patch a revision with its undo, refuse a stale one, and record what the learner picked", function* () {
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
  })

  test("list a course's diagrams, or one skill's", function* () {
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
  })
})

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

  it("have an endpoint for every tool, at the course or the diagram it's about", () => {
    const all = [...diagramHttpContracts.read, ...diagramHttpContracts.write]
    expect(all.map(({ endpoint }) => `${endpoint.method} ${endpoint.path}`)).toEqual([
      "GET /api/diagrams/guide",
      "POST /api/diagrams/check",
      "GET /api/diagrams/:diagramId",
      "GET /api/courses/:courseId/diagrams",
      "POST /api/courses/:courseId/diagrams",
      "PATCH /api/diagrams/:diagramId",
      "POST /api/diagrams/:diagramId/actions"
    ])
  })

  it.effect("answer over the typed HTTP client, holding readers to their scope", () =>
    Effect.gen(function* () {
      const { read, write } = yield* HttpApiTest.groups(TutorApi, ["read", "write"])
      const guide = yield* read.guide_diagram({ query: { type: "sequence" } })
      expect(guide.detail?.type).toBe("sequence")
      const report = yield* read.check_diagram({ payload: { source: { _tag: "Mermaid", text: sequence } } })
      expect(report).toMatchObject({ ok: true, type: "sequence" })
      const payload = {
        eventId: uuid(10),
        sessionId: SessionHandle.make("s_none"),
        skillId: SkillId.make("tables"),
        source: { _tag: "Mermaid", text: sequence } as const
      }
      const params = { courseId: CourseId.make("logic") }
      expect(yield* Effect.flip(write.show_diagram({ params, payload }))).toMatchObject({
        _tag: "ScopeMissing",
        needed: "tutor:write"
      })
    }).pipe(Effect.provide(serverFor(principal(["tutor:read"]))))
  )
})
