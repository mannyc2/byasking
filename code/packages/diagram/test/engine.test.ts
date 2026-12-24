import * as Layers from "@effect-diagram/board/Layers"
import * as Mermaid from "@effect-diagram/core/Mermaid"
import * as Types from "@effect-diagram/types/Types"
import { describe, expect, it, layer } from "@effect/vitest"
import { Effect, Option, Result, Schema } from "effect"
import {
  checkDiagram,
  diagramPartKeys,
  diagramTypeNamed,
  drawDiagramResponsive,
  drawDiagramSvg,
  inspectDiagram,
  parseDiagramSource,
  patchDiagram,
  resolveDiagramType,
  writeMermaid
} from "../src/engine.ts"
import { DiagramRefused } from "../src/problem.ts"
import { simpleToFlowchart } from "../src/simple.ts"
import { DIAGRAM_TYPES, DiagramCheckReport, type DiagramTypeName } from "../src/types.ts"
import { paradox } from "./fixtures.ts"

const MERMAID: ReadonlyArray<[DiagramTypeName, string]> = [
  ["flowchart", "flowchart LR\n  a[Opinion] -->|reasons| b[Knowledge]"],
  ["sequence", "sequenceDiagram\n  Socrates->>Meno: What is virtue?\n  Meno-->>Socrates: Many things"],
  ["timeline", "timeline\n  title Plato\n  399 BC : Socrates dies\n  387 BC : The Academy"],
  ["mindmap", "mindmap\n  root((Virtue))\n    Taught\n    Practised"],
  ["xychart", "xychart-beta\n  x-axis [jan, feb]\n  bar [3, 4]"]
]

const twoNodes = { nodes: [{ id: "a" }, { id: "b" }], edges: [] }

describe("types", () => {
  it("resolves all 33, by folder and by the engine's own name", () => {
    expect(DIAGRAM_TYPES).toHaveLength(33)
    for (const type of DIAGRAM_TYPES) {
      const { name } = resolveDiagramType(type)
      expect(diagramTypeNamed(name)).toEqual(Option.some(type))
      expect(diagramTypeNamed(type)).toEqual(Option.some(type))
    }
    expect(diagramTypeNamed("seance")).toEqual(Option.none())
  })
})

describe("parseDiagramSource", () => {
  it.each(MERMAID)("reads Mermaid as a %s, and the text it writes back reads the same", (type, text) => {
    const read = Result.getOrThrow(parseDiagramSource({ _tag: "Mermaid", text }))
    expect(read.type).toBe(type)
    expect(read.problems).toEqual([])
    expect(read.outline.length).toBeGreaterThan(1)

    const codec: Mermaid.Codec<any> = Types.byFolder[type].mermaid
    const again = Result.getOrThrow(
      parseDiagramSource({ _tag: "Mermaid", text: Mermaid.write(codec)(read.model).text })
    )
    expect(again).toMatchObject({ type, model: read.model, outline: read.outline })
  })

  it("refuses with problems, and never throws", () => {
    for (const source of [
      { _tag: "Mermaid", text: "hello" },
      { _tag: "Mermaid", text: "" },
      { _tag: "Model", type: "flowchart", model: "nonsense" },
      { _tag: "Model", type: "flowchart", model: { nodes: [{ id: 7 }], edges: [] } }
    ] as const) {
      const read = parseDiagramSource(source)
      if (Result.isSuccess(read)) return expect.fail(`${JSON.stringify(source)} was read`)
      expect(read.failure).toBeInstanceOf(DiagramRefused)
      expect(read.failure.problems.length).toBeGreaterThan(0)
    }
  })
})

describe("simpleToFlowchart", () => {
  it("carries words, signals, provenance and direction", () => {
    const model = simpleToFlowchart({ ...paradox, direction: "right" })
    expect(model).toMatchObject({ title: "Can virtue be taught?", layout: { direction: "LR" } })
    expect(model.nodes.map(({ class: classes, id, label }) => [id, label, classes])).toEqual([
      ["know", "You know it", "sig-link1 made-source"],
      ["need", "You need not inquire", "sig-link2 sig-conflict made-tutor"],
      ["mine", "Inquiry is recollection", "made-learner"]
    ])
    expect(model.edges).toMatchObject([
      { from: "know", to: "need", label: "so", class: "sig-attention" },
      { from: "mine", to: "need", head: "cross" }
    ])
  })
})

layer(Layers.test)("with fonts", (it) => {
  it.effect("checks every type's own example clean", () =>
    Effect.gen(function* () {
      for (const type of DIAGRAM_TYPES) {
        const model = resolveDiagramType(type).guide?.example
        const report = yield* checkDiagram({ _tag: "Model", type, model })
        expect({
          type,
          ok: report.ok,
          problems: report.problems.filter((problem) => problem.severity === "error")
        }).toEqual({
          type,
          ok: true,
          problems: []
        })
        expect(Schema.is(DiagramCheckReport)(report)).toBe(true)
      }
    })
  )

  it.effect("tells a diagram in words, with each signal and whose a part is", () =>
    Effect.gen(function* () {
      const { ok, outline, problems, type } = yield* checkDiagram(paradox)
      expect({ ok, problems, type }).toEqual({ ok: true, problems: [], type: "flowchart" })
      expect(outline[0]?.depth).toBe(0)
      const text = outline.map((line) => line.text)
      expect(text.find((line) => line.startsWith("You need not inquire"))).toContain("given up")
      expect(text).toContainEqual(expect.stringContaining("Leads to “You need not inquire”: so"))
      expect(text).toContainEqual(expect.stringContaining("Argues against “You need not inquire”"))
    })
  )

  it.effect("finds a broken reference, with the patch that mends it and the rest salvaged", () =>
    Effect.gen(function* () {
      const broken = {
        nodes: [{ id: "a" }, { id: "b" }],
        edges: [
          { from: "a", to: "ghost" },
          { from: "a", to: "b" }
        ]
      }
      const report = yield* checkDiagram({ _tag: "Model", type: "flowchart", model: broken })
      expect(report.ok).toBe(false)
      const [problem] = report.problems
      expect(problem).toMatchObject({ severity: "error", at: "/edges/a->ghost/to", fix: [{ op: "remove" }] })
      expect(report.salvaged).toMatchObject({ edges: [{ from: "a", to: "b" }] })
      expect(Schema.is(DiagramCheckReport)(report)).toBe(true)
    })
  )

  it.effect("reports text it can't read, without a type", () =>
    Effect.gen(function* () {
      const report = yield* checkDiagram({ _tag: "Mermaid", text: "hello" })
      expect(report).toMatchObject({ ok: false, type: null, outline: [] })
      expect(report.problems.length).toBeGreaterThan(0)
    })
  )

  it.effect("patches with every RFC 6902 operation, and its undo gives the model back", () =>
    Effect.gen(function* () {
      const { model, report, undo } = yield* patchDiagram("flowchart", twoNodes, [
        { op: "test", path: "/nodes/a/id", value: "a" },
        { op: "add", path: "/nodes/0/label", value: "Guess" },
        { op: "replace", path: "/nodes/a/label", value: "Opinion" },
        { op: "copy", from: "/nodes/a/label", path: "/nodes/b/label" },
        { op: "add", path: "/edges/-", value: { from: "a", to: "b" } }
      ])
      expect(report.ok).toBe(true)
      expect(model).toMatchObject({
        nodes: [
          { id: "a", label: "Opinion" },
          { id: "b", label: "Opinion" }
        ],
        edges: [{ from: "a", to: "b" }]
      })
      const back = yield* patchDiagram("flowchart", model, undo)
      expect(back.model).toEqual(twoNodes)
    })
  )

  it.effect("refuses a patch that breaks the diagram, or whose test fails", () =>
    Effect.gen(function* () {
      const dangling = yield* Effect.flip(
        patchDiagram("flowchart", twoNodes, [{ op: "add", path: "/edges/-", value: { from: "a", to: "ghost" } }])
      )
      const stale = yield* Effect.flip(
        patchDiagram("flowchart", twoNodes, [
          { op: "test", path: "/nodes/a/id", value: "z" },
          { op: "remove", path: "/nodes/b" }
        ])
      )
      const missing = yield* Effect.flip(
        patchDiagram("flowchart", twoNodes, [
          { op: "test", path: "/nodes/a/id", value: "a" },
          { op: "replace", path: "/nodes/a/label", value: "Opinion" }
        ])
      )
      for (const refused of [dangling, stale, missing]) {
        expect(refused).toBeInstanceOf(DiagramRefused)
        expect(refused.type).toBe("flowchart")
        expect(refused.problems[0]?.message).not.toBe("")
      }
    })
  )

  it.effect("titles a diagram over its source's own title", () =>
    Effect.gen(function* () {
      for (const source of [paradox, { _tag: "Mermaid", text: "flowchart LR\n  a --> b" }] as const) {
        const { model, report } = yield* inspectDiagram(source, { title: "Meno's paradox" })
        expect(model).toMatchObject({ title: "Meno's paradox" })
        expect(report.outline[0]?.text).toContain("Meno's paradox")
      }
    })
  )

  it.effect("draws an SVG in the tutor's look, in either scheme", () =>
    Effect.gen(function* () {
      const light = yield* drawDiagramSvg("flowchart", simpleToFlowchart(paradox))
      const dark = yield* drawDiagramSvg("flowchart", simpleToFlowchart(paradox), { scheme: "dark" })
      expect(light).toMatch(/^<svg/)
      expect(light).toContain("Can virtue be taught?")
      expect(dark).not.toBe(light)
    })
  )

  it.effect("draws what is left of a kept model that no longer reads, and never fails", () =>
    Effect.gen(function* () {
      const kept = { nodes: [{ id: "a", label: "Virtue" }], edges: [{ from: "a", to: "ghost" }] }
      expect(yield* drawDiagramSvg("flowchart", kept)).toContain("Virtue")
      expect(yield* drawDiagramSvg("flowchart", "nonsense")).toMatch(/^<svg/)
      expect(writeMermaid("flowchart", kept)).toContain("Virtue")
    })
  )

  it.effect("names every part a kept model holds, by its key", () =>
    Effect.gen(function* () {
      const keys = yield* diagramPartKeys("flowchart", simpleToFlowchart(paradox))
      expect([...keys]).toEqual(expect.arrayContaining(["nodes/know", "nodes/mine", "edges/know->need"]))
    })
  )

  it.effect("draws a form for each range of widths, narrowest first", () =>
    Effect.gen(function* () {
      const forms = yield* drawDiagramResponsive({
        _tag: "Mermaid",
        text: "flowchart LR\n  a[What is virtue?] --> b[Many virtues] --> c[One form] --> d[Knowledge] --> e[A gift]"
      })
      expect(forms.length).toBeGreaterThan(1)
      const starts = forms.map(({ from }) => from)
      expect(starts).toEqual([...starts].sort((a, b) => a - b))
      expect(forms[0]!.scene.width).toBeLessThan(forms.at(-1)!.scene.width)
    })
  )
})
