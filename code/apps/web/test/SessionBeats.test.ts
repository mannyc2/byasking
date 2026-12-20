import { describe, expect, it } from "@effect/vitest"
import { Effect, Schema } from "effect"
import { CourseStage } from "@tutor/core/ports/StageStore"
import { sceneAt } from "@tutor/ui/session-stage/logic"
import * as Text from "@effect-diagram/text/Text"
import { draw } from "../src/session/Board.ts"
import { onStage } from "../src/session/beats.ts"

const part = (id: string, text: string, madeBy = "source") => ({
  id,
  text,
  madeBy,
  ...(madeBy === "tutor" ? { why: "It follows from the last answer." } : {})
})
const beat = (seq: number, over: Record<string, unknown>) => ({
  beatId: `beat-${seq}`,
  sessionId: "session-1",
  courseId: "logic",
  seq,
  revision: 1,
  skillId: "validity",
  title: "Meno's paradox",
  scene: {
    _tag: "ArgumentMap",
    label: "Meno's argument",
    layout: "converging",
    premises: [part("p1", "You know it or you don't."), part("p2", "Either way you can't look for it.", "tutor")],
    conclusion: part("c", "Nobody can inquire.")
  },
  captions: [{ text: "Here is the argument." }],
  ask: null,
  citations: [],
  marks: [],
  focus: null,
  createdAt: `2026-12-19T09:0${seq}:00.000Z`,
  ...over
})
const own = (nodeId: string, over: Record<string, unknown> = {}) => ({
  nodeId,
  courseId: "logic",
  skillId: "validity",
  beatId: "beat-1",
  under: "p1",
  text: "Half knowing",
  createdAt: "2026-12-19T09:01:30.000Z",
  ...over
})
const stage = (beats: ReadonlyArray<unknown>, ownNodes: ReadonlyArray<unknown> = []) =>
  Schema.decodeUnknownSync(CourseStage)({
    courseId: "logic",
    sessionId: "session-1",
    beats,
    ownNodes,
    pendingAnswer: null,
    steer: null
  })
const at = (kept: CourseStage, index = 0) => {
  const on = onStage(kept, index)
  if (on === undefined) throw new Error("There's no such beat.")
  return on
}

describe("a beat as the page draws it", () => {
  it("cuts each sentence at its marks, and counts the question among the words", () => {
    const link1 = { link: "link1" }
    const captions = [
      {
        text: "It rests on the first premise, not the second.",
        marks: [{ phrase: "the first premise", signal: link1 }]
      },
      { text: "Look again." }
    ]
    const ask = { _tag: "Stage", says: { text: "Which one breaks?" } }
    const on = at(stage([beat(1, { captions, ask })]))
    expect(on.beat.says).toEqual([
      "It rests on ",
      { text: "the first premise", signal: link1 },
      ", not the second.",
      " ",
      "Look again."
    ])
    expect(on.beat.ask).toEqual({ _tag: "Stage", says: ["Which one breaks?"] })
    expect(on.words).toBe(14)
  })

  it("puts the learner's own nodes under the part they're about, only in the lesson's own skill", () => {
    const nodes = [own("mine"), own("elsewhere", { under: "gone" }), own("other", { skillId: "truth-tables" })]
    const { beat: shown, ownNodes } = at(stage([beat(1, {})], nodes))
    expect(ownNodes.map(({ nodeId }) => nodeId)).toEqual(["mine"])
    expect(shown.scene).toMatchObject({
      additions: [{ under: "p1", part: { id: "mine", text: "Half knowing", madeBy: "learner" } }]
    })
  })

  it("shows an earlier beat as it was, without what the learner added later", () => {
    const kept = stage([beat(1, {}), beat(2, {})], [own("later", { createdAt: "2026-12-19T09:05:00.000Z" })])
    expect(at(kept, 0).ownNodes).toEqual([])
    expect(at(kept, 1).ownNodes).toHaveLength(1)
  })

  it("holds the tutor's later marks back until every word is out, and lights the part to look at", () => {
    const marks = [{ part: "p1", signal: { state: "agree" } }]
    const on = at(stage([beat(1, { marks, focus: "c" })]))
    const signals = (revealed?: number) => {
      const scene = sceneAt(on.beat, revealed)
      return scene._tag === "ArgumentMap" ? [scene.premises[0]?.signal, scene.conclusion.signal] : undefined
    }
    expect(signals(3)).toEqual([undefined, undefined])
    expect(signals()).toEqual([{ state: "agree" }, { state: "attention" }])
  })

  it("keeps the signal a part has when the tutor only points at it", () => {
    const scene = {
      _tag: "CodeWalk",
      label: "The loop",
      firstLine: 40,
      lines: [{ tokens: [] }, { tokens: [], signal: { state: "conflict" } }]
    }
    const on = at(stage([beat(1, { scene, focus: "41" })]))
    const now = sceneAt(on.beat)
    expect(now._tag === "CodeWalk" && now.lines[1]?.signal).toEqual({ state: "conflict" })
  })
})

describe("a diagram on the board", () => {
  const diagram = {
    _tag: "Diagram" as const,
    label: "What the proof needs",
    nodes: [
      { id: "a", text: "Axiom", madeBy: "source" as const },
      { id: "b", text: "Lemma", madeBy: "tutor" as const },
      { id: "mine", text: "My step", madeBy: "learner" as const }
    ],
    edges: [
      { from: "a", to: "b" },
      { from: "b", to: "mine" }
    ],
    outline: [{ text: "Axiom", depth: 0 }],
    signals: { b: { link: "link1" as const } }
  }
  const drawn = (dims: boolean) =>
    draw({ beat: "beat-1", diagram, dims, width: 680 }).pipe(
      Effect.map(({ scene }) =>
        Object.fromEntries(
          scene.marks
            .filter(({ role }) => role === "node")
            .map(({ paint, part: id }) => [id?.replace("nodes/", ""), paint])
        )
      ),
      Effect.provideService(Text.TextMetrics, Text.metricsBuiltin)
    )

  it.effect("gives a marked part its hue, the learner's a dashed line with no fill, and dims the rest", () =>
    Effect.gen(function* () {
      const { a, b, mine } = yield* drawn(true)
      expect(b).toMatchObject({ fill: "var(--sig-link1-fill)", stroke: "var(--sig-link1-line)" })
      expect(b?.opacity).toBeUndefined()
      expect(mine).toMatchObject({ fill: "surface", stroke: "var(--sig-own-line)", dash: [6, 4] })
      expect(a?.opacity).toBe(0.35)
      expect((yield* drawn(false))["a"]?.opacity).toBeUndefined()
    })
  )
})
