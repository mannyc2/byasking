import * as Agent from "@effect-diagram/agent/Agent"
import * as Layers from "@effect-diagram/board/Layers"
import * as Types from "@effect-diagram/types/Types"
import { describe, expect, it, layer } from "@effect/vitest"
import { Effect, Layer } from "effect"
import {
  agentCheck,
  agentDiff,
  agentDraw,
  agentEdit,
  agentLayer,
  agentMoves,
  diagramSkillText,
  guideNeed,
  guideType
} from "../src/agent.ts"
import { resolveDiagramType } from "../src/engine.ts"
import { SIGNAL_NAMES } from "../src/look.ts"
import { DIAGRAM_TYPES, type DiagramSource } from "../src/types.ts"
import { paradox, steps } from "./fixtures.ts"

const chart: DiagramSource = { _tag: "Model", type: "flowchart", model: steps }

layer(Layer.mergeAll(Agent.refs(), Layers.test, Types.layer))("the agent's verbs", (it) => {
  it.effect("finds a type for a need, and teaches each of the 33", () =>
    Effect.gen(function* () {
      const found = yield* guideNeed("messages between two people over time")
      expect(JSON.stringify(found)).toContain("sequence")
      for (const type of DIAGRAM_TYPES) {
        const page = yield* guideType(type)
        expect({ type, refused: "problems" in page && !("schema" in page) }).toEqual({ type, refused: false })
        expect(JSON.stringify(page)).toContain(resolveDiagramType(type).name)
      }
    })
  )

  it.effect("checks any source, and mends a broken one with its own fix", () =>
    Effect.gen(function* () {
      for (const source of [chart, paradox, { _tag: "Mermaid", text: "flowchart LR\n  a --> b" } as const]) {
        expect(yield* agentCheck(source)).toMatchObject({ ok: true, type: "flowchart" })
      }
      const broken = { ...steps, edges: [{ from: "a", to: "ghost" }] }
      const report = yield* agentCheck({ _tag: "Model", type: "flowchart", model: broken })
      expect(report.ok).toBe(false)
      const ops = report.problems.flatMap(({ fix }) => fix ?? [])
      const mended = yield* agentEdit({ _tag: "Model", type: "flowchart", model: broken }, { ops })
      expect(mended.ok).toBe(true)
    })
  )

  it.effect("draws in the tutor's look, and takes the ref an answer gave", () =>
    Effect.gen(function* () {
      const drawn = yield* agentDraw(paradox)
      if (drawn._tag !== "Svg") return expect.fail(`drew ${drawn._tag}`)
      expect(drawn.svg).toContain("Atkinson")
      // The strike through a premise given up is the look's, not a label gone wrong.
      expect(drawn.problems).toEqual([])
      const again = yield* agentDraw({ ref: drawn.ref }, { as: "words" })
      expect(JSON.stringify(again)).toContain("You need not inquire")
    })
  )

  it.effect("edits whole or not at all, by patch or by lines, and takes it back", () =>
    Effect.gen(function* () {
      const edited = yield* agentEdit(chart, { ops: [{ op: "replace", path: "/nodes/b/label", value: "Better" }] })
      expect(edited.ok).toBe(true)
      expect(edited.undo).toEqual([{ op: "replace", path: "/nodes/b/label", value: "B" }])
      const refused = yield* agentEdit(chart, { ops: [{ op: "remove", path: "/nodes/ghost" }] })
      expect(refused.ok).toBe(false)
      expect(refused.problems.length).toBeGreaterThan(0)
    })
  )

  it.effect("says what changed between two diagrams", () =>
    Effect.gen(function* () {
      const model = { ...steps, nodes: [...steps.nodes, { id: "d", label: "A fourth" }] }
      const { patch, words } = yield* agentDiff(chart, { _tag: "Model", type: "flowchart", model })
      expect(patch).toHaveLength(1)
      expect(words).toContain("nodes/d")
    })
  )

  it.effect("lists where a part can be dragged, and each drop's patch applies", () =>
    Effect.gen(function* () {
      const { choices, problems } = yield* agentMoves(chart, "nodes/b")
      expect(problems).toEqual([])
      expect(choices.map(({ label }) => label)).toContain("Move B before A")
      for (const { patch } of choices) {
        expect((yield* agentEdit(chart, { ops: patch })).ok).toBe(true)
      }
      const nowhere = yield* agentMoves(chart, "nodes/ghost")
      expect(nowhere.choices).toEqual([])
      expect(nowhere.problems.length).toBeGreaterThan(0)
    })
  )
})

describe("outside a test", () => {
  it.live("runs on its own layer, with no types to provide", () =>
    Effect.gen(function* () {
      expect(yield* agentCheck({ _tag: "Mermaid", text: 'pie\n  "Dogs" : 3' })).toMatchObject({ ok: true })
    }).pipe(Effect.provide(agentLayer()))
  )

  it("teaches the verbs, the types asked for and the signals", () => {
    const text = diagramSkillText()
    expect(text.startsWith("---")).toBe(true)
    for (const type of DIAGRAM_TYPES) expect(text).toContain(resolveDiagramType(type).name)
    for (const name of SIGNAL_NAMES) expect(text).toContain(`sig-${name}`)
    expect(diagramSkillText(["pie"]).length).toBeLessThan(text.length)
  })
})
