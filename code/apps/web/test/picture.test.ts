import { assert, describe, it } from "@effect/vitest"
import * as Diagram from "@effect-diagram/core/Diagram"
import { Flowchart } from "@effect-diagram/types/types/flowchart"
import { Effect } from "effect"
import { drawingLayer, drawPicture } from "../src/session/SessionPicture.ts"
import { flowchartOf, OWN_ID, pictureOf } from "../src/session/picture.ts"
import { answeredBeat, oneBeat } from "./sessionFixture.ts"

describe("the session picture", () => {
  it("shows the parts of the stage's step, joined, with the answer last", () => {
    const early = pictureOf(oneBeat.beats[0]!, 0)
    assert.deepStrictEqual(early.nodes.map((n) => n.id), ["p2", "p3", "c"])
    assert.deepStrictEqual(early.joins, [{ from: ["p2", "p3"], to: "c" }])
    const answered = pictureOf(answeredBeat.beats[0]!, 1)
    assert.deepStrictEqual(answered.nodes.at(-1), {
      id: OWN_ID,
      label: "“The first one”\nYou either know a thing or you don't.",
      state: "own"
    })
    const chart = flowchartOf(answered)
    assert.deepStrictEqual(chart.edges.at(-1), { from: "c", to: OWN_ID, line: "dotted" })
    assert.deepStrictEqual(chart.look?.rules, [{ when: { class: "own" }, set: { stroke: "accentLine", dash: [5, 4] } }])
  })

  it.effect("is a flowchart effect-diagram draws without problems, in a form for each width", () =>
    Effect.gen(function*() {
      const input = pictureOf(answeredBeat.beats[0]!, 1)
      assert.deepStrictEqual(Diagram.problems(Flowchart, flowchartOf(input)), [])
      const forms = yield* drawPicture(input)
      assert.isAbove(forms.length, 0)
      assert.strictEqual(forms[0]!.from, 280)
      const marks = forms[0]!.scene.marks.map((m) => m.id)
      for (const id of ["p1", "p2", "p3", "c", OWN_ID]) assert.isTrue(marks.some((m) => m.includes(id)), id)
    }).pipe(Effect.provide(drawingLayer)))
})
