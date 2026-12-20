import { TestDevice } from "@effect/ui-native/testing"
import { describe, expect, it } from "@effect/vitest"
import { type CodeMorphSpec, morphExamples } from "@tutor/media"
import { Effect, Layer } from "effect"
import { HtmlLocator, HtmlPlay, TestMediaQueries } from "effect/ui/html/testing"
import { Locator, Play, Story, TestHost } from "effect/ui/testing"
import {
  blanksOf,
  changeWords,
  CodeMorphEvents as Events,
  CodeMorphMessage as Message,
  type CodeMorphModel,
  morphRows,
  openAt,
  steppedTo
} from "../src/media.logic.ts"
import * as native from "../src/media.native.ts"
import * as web from "../src/media.web.ts"

const { python, sql, typescript } = morphExamples
/** Decision 14: two values never share a line with a mark between them. */
const SEPARATOR = /\S\s+(·|•|\||\/|—|–|-)\s+\S/
const TestLive = Layer.mergeAll(TestHost.layer(), TestDevice.layer("ios"), TestMediaQueries.layer)

const at = (spec: CodeMorphSpec, ...steps: ReadonlyArray<number>): CodeMorphModel =>
  steps.reduce((model, step) => steppedTo(model, spec, step), openAt(spec, 0))

describe("CodeMorphLogic", () => {
  it.effect("steps through, stops at each end, and says where it is", () =>
    Effect.gen(function* () {
      const s = yield* Story.make(web.CodeMorphComponent, { spec: python })
      expect(s.model).toMatchObject({ stepIndex: 0, previousStepIndex: null, turn: 0, said: "" })
      s.send(Message.PrevStep())
      expect(s.model.turn).toBe(0)
      s.send(Message.NextStep()).emitted(Events.Stepped({ index: 1 }))
      expect(s.model).toMatchObject({ stepIndex: 1, previousStepIndex: 0, turn: 1 })
      expect(s.model.said).toBe("Step 2 of 4: With a memory. 3 lines added.")
      s.send(Message.SteppedTo({ index: 99 })).emitted(Events.Stepped({ index: 3 }))
      expect(s.model).toMatchObject({ stepIndex: 3, previousStepIndex: 1 })
      s.send(Message.NextStep())
      expect(s.model.turn).toBe(2)
    }).pipe(Effect.scoped)
  )

  it.effect("goes where a clock says, and tells nobody, since the tutor is saying it", () =>
    Effect.gen(function* () {
      const s = yield* Story.make(web.CodeMorphComponent, { spec: sql, at: 1 })
      expect(s.model.stepIndex).toBe(1)
      s.send(Message.FollowedClock({ index: 2 })).expectNone()
      expect(s.model).toMatchObject({ stepIndex: 2, previousStepIndex: 1, said: "" })
    }).pipe(Effect.scoped)
  )

  it.effect("keeps the picked line while it's there, and lets go when it leaves", () =>
    Effect.gen(function* () {
      const s = yield* Story.make(web.CodeMorphComponent, { spec: sql })
      const pick = (lineId: string, picked: string | null = lineId) =>
        s.send(Message.PickedLine({ lineId })).emitted(Events.Picked({ lineId: picked }))
      pick("from")
      s.send(Message.NextStep()).emitted(Events.Stepped({ index: 1 }))
      expect(s.model.selectedLineId).toBe("from")
      pick("index")
      s.send(Message.NextStep()).emitted(Events.Stepped({ index: 2 }))
      expect(s.model.selectedLineId).toBeNull()
      s.send(Message.PickedLine({ lineId: "nowhere" }))
      expect(s.model.selectedLineId).toBeNull()
      pick("from")
      pick("from", null)
    }).pipe(Effect.scoped)
  )

  it.effect("checks a blank, and forgets the verdict once it's changed", () =>
    Effect.gen(function* () {
      const s = yield* Story.make(web.CodeMorphComponent, { spec: python, at: 2 })
      const slotId = "next"
      const submit = Message.SubmittedSlot({ slotId })
      s.send(submit).expectNone()
      s.send(Message.EditedSlot({ slotId, value: "a, b" }))
      s.send(submit).emitted(Events.Answered({ slotId, value: "a, b", verdict: "incorrect" }))
      expect(s.model.slotResults[slotId]?.verdict).toBe("incorrect")
      expect(s.model.said).toMatch(/^Not quite\. After one round/)
      s.send(Message.EditedSlot({ slotId, value: "b, a + b" }))
      expect(s.model.slotResults).toEqual({})
      s.send(submit).emitted(Events.Answered({ slotId, value: "b, a + b", verdict: "correct" }))
      expect(s.model.said).toBe("That's right.")
      // A blank that isn't on the stage takes nothing.
      s.send(Message.PrevStep()).emitted(Events.Stepped({ index: 1 }))
      s.send(Message.EditedSlot({ slotId, value: "x" }))
      expect(s.model.slotValues).toEqual({ next: "b, a + b" })
    }).pipe(Effect.scoped)
  )

  it.effect("cuts between steps once less motion is asked for", () =>
    Effect.gen(function* () {
      const s = yield* Story.make(web.CodeMorphComponent, { spec: typescript })
      s.send(Message.ChangedMotion({ reduced: true }))
      s.send(Message.NextStep()).emitted(Events.Stepped({ index: 1 }))
      expect(s.model.transition).toMatchObject({ instant: true, exits: [] })
      const asked = yield* Story.make(web.CodeMorphComponent, { spec: typescript, reducedMotion: true })
      asked.send(Message.ChangedMotion({ reduced: false }))
      expect(asked.model.reducedMotion).toBe(true)
    }).pipe(Effect.scoped)
  )

  it("holds together through any few presses", () => {
    const explored = Story.explore(
      native.CodeMorphComponent,
      { spec: python, at: 2 },
      {
        messages: [
          Message.NextStep(),
          Message.PrevStep(),
          Message.SteppedTo({ index: 0 }),
          Message.PickedLine({ lineId: "step" }),
          Message.MovedPick({ by: 1 }),
          Message.MovedPick({ by: -1 }),
          Message.EditedSlot({ slotId: "next", value: "b, a+b" }),
          Message.SubmittedSlot({ slotId: "next" }),
          Message.ToggledDiff()
        ],
        invariant: ({ model }) => {
          const rows = morphRows(python, model)
          const ids = rows.map(({ id }) => id)
          return (
            model.transition.to === python.steps[model.stepIndex]?.id &&
            (model.selectedLineId === null || ids.includes(model.selectedLineId)) &&
            rows.filter(({ isTabStop }) => isTabStop).length === 1 &&
            // A verdict is always about what's in the blank now.
            Object.values(model.slotResults).every(({ slotId, value }) => model.slotValues[slotId] === value)
          )
        },
        depth: 5,
        states: 20_000
      }
    )
    expect(explored.states).toBeGreaterThan(100)
  })
})

describe("morphRows", () => {
  it("names each line by its number, what became of it and its code", () => {
    const labels = (model: CodeMorphModel) => morphRows(python, model).map(({ label }) => label)
    expect(labels(at(python, 2))).toEqual([
      "Line 1: def fib(n):",
      "Line 2, added: a, b = 0, 1",
      "Line 3, added: for _ in range(n):",
      "Line 4, added: a, b = blank",
      "Line 5, changed: return a"
    ])
    expect(labels({ ...at(python, 2), showDiffGutter: false })[1]).toBe("Line 2: a, b = 0, 1")
    expect(labels({ ...at(python, 2), slotValues: { next: "b, a" } })[3]).toBe("Line 4, added: a, b = b, a")
  })

  it("dims what the step isn't about, and never the line that's picked", () => {
    const dimmed = (model: CodeMorphModel) => morphRows(python, model).flatMap((row) => (row.dimmed ? [row.id] : []))
    expect(dimmed(openAt(python, 0))).toEqual(["def", "base", "base-value"])
    expect(dimmed({ ...openAt(python, 0), selectedLineId: "def" })).toEqual(["base", "base-value"])
  })

  it("has a blank to fill only where the learner is asked", () => {
    expect(blanksOf(morphRows(python, at(python, 2))).map(({ slot }) => slot.id)).toEqual(["next"])
    expect(blanksOf(morphRows(python, at(python, 3)))).toEqual([])
  })

  it("counts a change in words", () => {
    expect(changeWords(at(typescript, 1).transition)).toBe("4 lines changed, 2 removed.")
    expect(changeWords(openAt(typescript, 0).transition)).toBe("No lines changed.")
  })
})

const named = (name: string) => HtmlLocator.role("button", { name })
const line = (change: string) => Locator.className("u-morph-line").pipe(Locator.and(Locator.attr("data-morph", change)))

describe("CodeMorph on the web", () => {
  const draw = (spec: CodeMorphSpec, props: { readonly at?: number; readonly hideCaption?: boolean } = {}) =>
    HtmlPlay.make(web.CodeMorphComponent, { spec, ...props })

  it.effect("draws each change with how far it came, and plays the same one again", () =>
    Effect.gen(function* () {
      const play = yield* draw(typescript)
      const stage = Locator.className("u-code-morph")
      yield* play.expect(line("stay")).toHaveCount(6)
      expect(play.root.get(stage).attrs?.["data-turn"]).toBeUndefined()
      yield* play.click(named("Next step"))
      yield* play.expect(line("edit")).toHaveCount(4)
      expect(play.root.get(stage).attrs?.["data-turn"]).toBe("odd")
      yield* play.expect(Locator.className("u-morph-exit")).toHaveCount(2)
      yield* play.click(named("Step 3 of 4: A typed error"))
      yield* play.expect(line("enter")).toHaveCount(5)
      expect(play.root.get(stage).attrs?.["data-turn"]).toBe("even")
      const moved = play.root
        .all(line("stay"))
        .map((each) => /--morph-delta-y: ?(-?\d+)/.exec(String(each.attrs?.["style"]))?.[1])
      // Four lines came in above it, and one with a note above the last two.
      expect(moved).toEqual(["-4", "-4", "-6", "-6"])
    }).pipe(Effect.scoped, Effect.provide(TestLive))
  )

  it.effect("fills a blank in place, and answers in words with no strike", () =>
    Effect.gen(function* () {
      const play = yield* draw(python, { at: 2 })
      const blank = HtmlLocator.label("the next pair")
      yield* play.expect(named("Check")).toHaveAttributes({ "aria-disabled": "true" })
      yield* play.type(blank, "a, b")
      yield* play.click(named("Check"))
      yield* play.expect(Locator.className("u-morph-result")).toHaveText(/^Not quite\./)
      yield* play.expect(Locator.attr("data-state", "conflict")).toBeAbsent()
      yield* play.type(blank, "b, a+b")
      yield* play.expect(Locator.className("u-morph-result")).toBeAbsent()
      yield* play.keydown(blank, "Enter")
      yield* play.expect(blank).toHaveAttributes({ "data-state": "agree" })
      yield* play.expect(Locator.className("u-morph-result")).toHaveText("That's right.")
    }).pipe(Effect.scoped, Effect.provide(TestLive))
  )

  it.effect("picks a line, and takes the pick up and down with the arrows", () =>
    Effect.gen(function* () {
      const play = yield* draw(sql, { at: 1 })
      const picked = Locator.className("u-morph-pick").pipe(Locator.and(Locator.attr("aria-pressed", "true")))
      yield* play.click(named("Line 4: FROM reviews"))
      yield* play.keydown(picked, "ArrowDown")
      yield* play.expect(picked).toHaveAttributes({ "aria-label": "Line 5: WHERE reviewed_at >= '2026-12-01'" })
      expect(play.root.all(Locator.attr("tabindex", "0"))).toHaveLength(1)
      yield* play.expect(picked).toBeFocused()
    }).pipe(Effect.scoped, Effect.provide(TestLive))
  )

  it.effect("hides the marks and the caption when asked, and the steps when there's one", () =>
    Effect.gen(function* () {
      const play = yield* draw(sql, { hideCaption: true })
      const { steps } = sql
      expect(play.root.text()).not.toContain(steps[0]?.caption)
      yield* play.click(named("Next step"))
      yield* play.expect(Locator.className("u-morph-mark")).toExist()
      yield* play.click(named("Show changes"))
      yield* play.expect(Locator.className("u-morph-mark")).toBeAbsent()
      const one = yield* draw({ ...sql, steps: steps.slice(0, 1) })
      yield* one.expect(named("Next step")).toBeAbsent()
      yield* one.expect(named("Show changes")).toBeAbsent()
    }).pipe(Effect.scoped, Effect.provide(TestLive))
  )

  it.effect("cuts when the device asks for less motion", () =>
    Effect.gen(function* () {
      const play = yield* draw(typescript)
      yield* TestMediaQueries.set("(prefers-reduced-motion: reduce)", true)
      yield* TestHost.settle
      yield* play.click(named("Next step"))
      yield* play.expect(Locator.className("u-morph-exit")).toBeAbsent()
      expect(play.root.get(Locator.className("u-code-morph")).attrs?.["data-turn"]).toBeUndefined()
    }).pipe(Effect.scoped, Effect.provide(TestLive))
  )

  it.effect("joins no two values with a mark, at any step of any lesson", () =>
    Effect.gen(function* () {
      for (const spec of Object.values(morphExamples)) {
        const play = yield* draw(spec)
        for (let step = 1; step < spec.steps.length; step++) {
          yield* play.click(named("Next step"))
          for (const text of play.root.all(Locator.tag("p")).map(Locator.textOf)) expect(text).not.toMatch(SEPARATOR)
        }
        yield* play.expect(named("Next step")).toHaveAttributes({ "aria-disabled": "true" })
      }
    }).pipe(Effect.scoped, Effect.provide(TestLive))
  )
})

const called = (name: string) =>
  Locator.make(`view named ${JSON.stringify(name)}`, (root) =>
    Locator.elements(root).filter((node) => node.props?.["accessibilityLabel"] === name)
  )
const press = { x: 0, y: 0 }

describe("CodeMorph on iOS", () => {
  it.effect("steps, picks a line and fills a blank, over the same logic", () =>
    Effect.gen(function* () {
      const play = yield* Play.make(native.CodeMorphComponent, { spec: python, at: 1 })
      yield* play.fire(called("Next step"), "press", press)
      expect(play.root.model()?.stepIndex).toBe(2)
      expect(play.root.text()).toContain("Step 3 of 4")
      yield* play.fire(called("Line 5, changed: return a"), "press", press)
      expect(play.root.model()?.selectedLineId).toBe("base-value")
      const field = Locator.tag("input")
      yield* play.fire(field, "input", { value: "b, a+b" })
      yield* play.fire(called("Check"), "press", press)
      expect(play.root.text()).toContain("That's right.")
      // The answer is in the line, as it's typed.
      yield* play.expect(called("Line 4, added: a, b = b, a+b")).toExist()
    }).pipe(Effect.scoped, Effect.provide(TestLive))
  )
})
