import { OpenTui } from "@effect/ui-opentui"
import { OpenTuiPlay } from "@effect/ui-opentui/testing"
import { describe, expect, it } from "@effect/vitest"
import { FollowLink } from "@tutor/design-system/tui"
import { DateTime, Effect, Layer, Schema } from "effect"
import { UiSchema, type View } from "effect/ui"
import { Locator, TestHost } from "effect/ui/testing"
import * as logic from "../src/session-stage.logic.ts"
import * as Tui from "../src/session-stage.tui.ts"

const Said = UiSchema.TaggedEnum({
  Said: { what: Schema.String },
  Steered: { event: logic.SteerEvent }
})
type Said = typeof Said.Type
const say = (what: string): Said => Said.Said({ what })

/** Draws one view on the test host, and keeps what it sends. */
const show = <R>(view: (h: OpenTui.H<Said>) => OpenTui.NoTextInput<Said, R>) =>
  OpenTuiPlay.make(
    OpenTui.component({ name: "Shown", model: Schema.Array(Said), message: Said }).make({
      init: () => [],
      update: ($, message) => [...$.model, message],
      view: (h): View.Content<Said, R> => h.box.children(view(h))
    }),
    {}
  )

const headless = Effect.provide(
  Layer.merge(
    TestHost.layer(),
    FollowLink.toLayer(() => Effect.void)
  )
)
const named = (name: string) => Locator.attr("aria-label", name)

const now = DateTime.makeZonedUnsafe("2026-12-19T10:20:00Z", { timeZone: "Europe/Athens" })

const argument: logic.ArgumentMapScene = {
  _tag: "ArgumentMap",
  label: "Meno's argument",
  layout: "converging",
  premises: [
    { id: "p1", text: "You either know it or you do not.", madeBy: "source" },
    { id: "p2", text: "If you know it, you need not inquire.", madeBy: "source", signal: { link: "link1" } },
    { id: "p3", text: "He leaves out half knowing.", madeBy: "tutor", name: "this reading" }
  ],
  conclusion: { id: "end", text: "So inquiry is impossible.", madeBy: "source" },
  additions: []
}

const beat: logic.Beat = {
  id: "beat-1",
  says: ["One two ", { text: "three", signal: { link: "link1" } }, " four."],
  scene: argument,
  cues: [],
  ask: { _tag: "Words", says: ["Which one?"] }
}

const shell = (
  state: logic.SessionState<Said>,
  o: Partial<logic.SessionShellOptions<Said>> = {}
): logic.SessionShellOptions<Said> => ({
  layout: "desktop",
  state,
  agent: "claude_code",
  bar: {
    title: "Meno's paradox",
    steer: { key: "steer", open: false, onEmit: (event) => Said.Steered({ event }) },
    onEnd: say("ended")
  },
  label: argument.label,
  beat,
  steps: { count: 5, current: 1, onStep: (index) => say(`step ${index}`) },
  answer: {
    key: "answer",
    label: "Your answer",
    placeholder: "Type your answer",
    value: "The first",
    onUpdate: say,
    onSubmit: say("sent")
  },
  keys: [{ key: "[", label: "Step back" }],
  ...o
})

const choice = (state: logic.ChoiceAnswerState, form: "onStage" | "list"): logic.ChoiceAnswerOptions<Said> => ({
  key: "choice",
  label: "How did he know?",
  form,
  state,
  choices: [
    { value: "taught", label: "He was taught" },
    { value: "recalled", label: "He recalled it" }
  ],
  onPick: (value) => say(`picked ${value}`),
  onSubmit: say("sent")
})

describe("ChoiceAnswer in a terminal", () => {
  for (const form of ["onStage", "list"] as const) {
    it.effect(`picks with a number key, ${form}`, () =>
      Effect.gen(function* () {
        const play = yield* show((h) => Tui.ChoiceAnswer(h, choice({ _tag: "Idle" }, form)))
        yield* play.pressKey("2")
        yield* play.pressKey("1")
        expect(play.root.model()).toEqual([say("picked recalled"), say("picked taught")])
      }).pipe(Effect.scoped, headless)
    )
  }

  it.effect("numbers the answers only while one can be picked", () =>
    Effect.gen(function* () {
      const open = yield* show((h) => Tui.ChoiceAnswer(h, choice({ _tag: "Idle" }, "onStage")))
      expect(open.root.text()).toContain("1  He was taught")
      const sent = yield* show((h) => Tui.ChoiceAnswer(h, choice({ _tag: "Submitted", value: "recalled" }, "onStage")))
      expect(sent.root.text()).not.toContain("1  He was taught")
      expect(sent.root.text()).toContain("◇He recalled it")
    }).pipe(Effect.scoped, headless)
  )
})

describe("SessionShell in a terminal", () => {
  const draw = (state: logic.SessionState<Said>, o?: Partial<logic.SessionShellOptions<Said>>) =>
    show((h) =>
      Tui.SessionShell(h, shell(state, o), {
        scene: Tui.ArgumentMap(h, {
          key: "map",
          scene: argument,
          state: state._tag === "AwaitingAnswer" ? "answering" : "resting",
          onPress: (part) => say(`pressed ${part}`)
        }),
        summary: h.text.children("What we did")
      })
    )

  it.effect("steers with h, e and j, as the menu's own events", () =>
    Effect.gen(function* () {
      const play = yield* draw({ _tag: "AwaitingAnswer" })
      yield* play.pressKey("h")
      yield* play.pressKey("e")
      yield* play.pressKey("j")
      expect(play.root.model()).toEqual(
        (["harder", "easier", "tell"] as const).map((steer) =>
          Said.Steered({ event: logic.SteerEvent.PickedSteer({ steer }) })
        )
      )
    }).pipe(Effect.scoped, headless)
  )

  it.effect("goes back and on a step with [ and ]", () =>
    Effect.gen(function* () {
      const play = yield* draw({ _tag: "AwaitingAnswer" })
      expect(play.root.text()).toContain("Step 2 of 5")
      yield* play.pressKey("[")
      yield* play.pressKey("]")
      expect(play.root.model()).toEqual([say("step 0"), say("step 2")])
    }).pipe(Effect.scoped, headless)
  )

  it.effect("takes a part of the scene as the answer, and Enter sends what's typed", () =>
    Effect.gen(function* () {
      const play = yield* draw({ _tag: "AwaitingAnswer" })
      yield* play.click("You either know it or you do not.")
      yield* play.click(Locator.tag("input"))
      yield* play.fire(Locator.tag("input"), "enter", { value: "The first" })
      expect(play.root.model()).toEqual([say("pressed p1"), say("sent")])
    }).pipe(Effect.scoped, headless)
  )

  it.effect("leaves the steering keys to the words while the learner is typing", () =>
    Effect.gen(function* () {
      const play = yield* draw({ _tag: "AwaitingAnswer" })
      yield* play.click(Locator.tag("input"))
      yield* play.type("he")
      expect(play.root.model()).not.toContainEqual(
        Said.Steered({ event: logic.SteerEvent.PickedSteer({ steer: "harder" }) })
      )
    }).pipe(Effect.scoped, headless)
  )

  it.effect("draws every state, and shows the summary once it's over", () =>
    Effect.gen(function* () {
      const states: ReadonlyArray<logic.SessionState<Said>> = [
        { _tag: "Starting" },
        { _tag: "Playing" },
        { _tag: "AwaitingTutor", wait: "lost", action: { does: "retry", onPress: say("retried") } },
        { _tag: "Replaying", onReturn: say("returned") },
        { _tag: "Paused", onResume: say("resumed") },
        {
          _tag: "LeasedElsewhere",
          holder: { agent: "cursor", where: "other-agent" },
          onWatch: say("watched"),
          onTakeOver: say("took over")
        },
        { _tag: "Offline" }
      ]
      for (const state of states) {
        const play = yield* draw(state)
        expect(play.root.text()).toContain("Meno's paradox")
        expect(play.root.text()).not.toContain("What we did")
      }
      const over = yield* draw({ _tag: "Ended" })
      expect(over.root.text()).toContain("What we did")
    }).pipe(Effect.scoped, headless)
  )
})

describe("scenes in a terminal", () => {
  it.effect("draw a diagram with its outline to open, and its problems when its check failed", () =>
    Effect.gen(function* () {
      const diagram: logic.DiagramModel = {
        _tag: "Diagram",
        label: "Opinion and knowledge",
        nodes: ["Opinion", "Knowledge"].map((text) => ({ id: text, text, madeBy: "source" })),
        edges: [{ from: "Opinion", to: "Knowledge" }],
        outline: [{ text: "Opinion comes first", depth: 0 }],
        signals: {}
      }
      const options = (state: logic.DiagramState): logic.DiagramSceneOptions<Said> => ({
        key: "diagram",
        label: diagram.label,
        diagram: state,
        outlineOpen: false,
        onToggleOutline: (open) => say(`outline ${open}`)
      })
      const ready = yield* show((h) => Tui.DiagramScene(h, options({ _tag: "Ready", diagram })))
      expect(ready.root.all(named("Opinion"))).toHaveLength(1)
      expect(ready.root.text()).toContain("▼")
      yield* ready.click(logic.outlineDisclosure(options({ _tag: "Ready", diagram })).label)
      expect(ready.root.model()).toEqual([say("outline true")])

      const failed = yield* show((h) => Tui.DiagramScene(h, options({ _tag: "CheckFailed", diagram })))
      expect(failed.root.text()).toContain(logic.DIAGRAM_FAILED)
      expect(failed.root.text()).toContain("Opinion comes first")
    }).pipe(Effect.scoped, headless)
  )

  it.effect("take a line of code as an answer", () =>
    Effect.gen(function* () {
      const scene: logic.CodeWalkScene = {
        _tag: "CodeWalk",
        label: "When a review comes next",
        firstLine: 12,
        lines: ["const next = () => {", "  return strength * 2", "}"].map((text) => ({
          tokens: [{ kind: "plain", text }]
        }))
      }
      const play = yield* show((h) =>
        Tui.CodeWalk(h, {
          key: "code",
          mode: "read",
          scene,
          state: "answering",
          onPress: (line) => say(`line ${line}`)
        })
      )
      yield* play.click("return strength * 2")
      expect(play.root.model()).toEqual([say("line 13")])
    }).pipe(Effect.scoped, headless)
  )

  it.effect("draw a stretch of a timeline heavier, with its words under it", () =>
    Effect.gen(function* () {
      const points = ["Then", "Between", "Now"].map((text) => ({
        id: text,
        text,
        madeBy: "source" as const,
        when: { words: `In ${text}` }
      }))
      const play = yield* show((h) =>
        Tui.Timeline(h, {
          key: "line",
          now,
          scene: { _tag: "Timeline", label: "Three days", axis: "horizontal", points },
          state: "resting"
        })
      )
      expect(play.root.text()).toMatch(/Then.*Between.*Now/s)
    }).pipe(Effect.scoped, headless)
  )
})
