import { describe, expect } from "@effect/vitest"
import { Locator } from "effect/ui/testing"
import * as logic from "../src/session-stage.logic.ts"
import * as Tui from "../src/session-stage.tui.ts"
import { type Sent, inTerminal, itInTerminal, labelled, send } from "./support/hosts.ts"
import { argument, choiceOptions, code, everyState, now, shellOptions } from "./support/lesson.ts"

describe("ChoiceAnswer in a terminal", () => {
  for (const form of ["onStage", "list"] as const) {
    itInTerminal(`picks with a number key, ${form}`, function* () {
      const play = yield* inTerminal((h) => Tui.ChoiceAnswer(h, choiceOptions({ _tag: "Idle" }, form)))
      yield* play.pressKey("2")
      yield* play.pressKey("1")
      expect(play.root.model()).toEqual(["picked recalled", "picked taught"])
    })
  }

  itInTerminal("numbers the answers only while one can be picked", function* () {
    const open = yield* inTerminal((h) => Tui.ChoiceAnswer(h, choiceOptions({ _tag: "Idle" }, "onStage")))
    expect(open.root.text()).toContain("1  He was taught")
    const sent = yield* inTerminal((h) =>
      Tui.ChoiceAnswer(h, choiceOptions({ _tag: "Submitted", value: "recalled" }, "onStage"))
    )
    expect(sent.root.text()).not.toContain("1  He was taught")
    expect(sent.root.text()).toContain("◇He recalled it")
  })
})

describe("SessionShell in a terminal", () => {
  const draw = (state: logic.SessionState<Sent>, o?: Partial<logic.SessionShellOptions<Sent>>) =>
    inTerminal((h) =>
      Tui.SessionShell(h, shellOptions(state, { keys: [{ key: "[", label: "Step back" }], ...o }), {
        scene: Tui.ArgumentMap(h, {
          key: "map",
          scene: argument,
          state: state._tag === "AwaitingAnswer" ? "answering" : "resting",
          onPress: (part) => send(`pressed ${part}`)
        }),
        summary: h.text.children("What we did")
      })
    )

  itInTerminal("steers with h, e and j, as the menu's own events", function* () {
    const play = yield* draw({ _tag: "AwaitingAnswer" })
    yield* play.pressKey("h")
    yield* play.pressKey("e")
    yield* play.pressKey("j")
    expect(play.root.model()).toEqual(
      (["harder", "easier", "tell"] as const).map((steer) => JSON.stringify(logic.SteerEvent.PickedSteer({ steer })))
    )
  })

  itInTerminal("goes back and on a step with [ and ]", function* () {
    const play = yield* draw({ _tag: "AwaitingAnswer" })
    expect(play.root.text()).toContain("Step 2 of 5")
    yield* play.pressKey("[")
    yield* play.pressKey("]")
    expect(play.root.model()).toEqual(["step 0", "step 2"])
  })

  itInTerminal("takes a part of the scene as the answer, and Enter sends what's typed", function* () {
    const play = yield* draw({ _tag: "AwaitingAnswer" })
    yield* play.click("You either know it or you do not.")
    yield* play.click(Locator.tag("input"))
    yield* play.fire(Locator.tag("input"), "enter", { value: "The first" })
    expect(play.root.model()).toEqual(["pressed p1", "sent"])
  })

  itInTerminal("leaves the steering keys to the words while the learner is typing", function* () {
    const play = yield* draw({ _tag: "AwaitingAnswer" })
    yield* play.click(Locator.tag("input"))
    yield* play.type("he")
    expect(play.root.model()).not.toContainEqual(
      send(JSON.stringify(logic.SteerEvent.PickedSteer({ steer: "harder" })))
    )
  })

  itInTerminal("draws every state, and shows the summary once it's over", function* () {
    for (const state of everyState) {
      const play = yield* draw(state)
      if (state._tag !== "Ended") expect(play.root.text()).toContain("Meno's paradox")
      expect(play.root.text().includes("What we did")).toBe(state._tag === "Ended")
    }
  })
})

describe("scenes in a terminal", () => {
  itInTerminal("draw a diagram with its outline to open, and its problems when its check failed", function* () {
    const diagram: logic.DiagramModel = {
      _tag: "Diagram",
      label: "Opinion and knowledge",
      nodes: ["Opinion", "Knowledge"].map((text) => ({ id: text, text, madeBy: "source" })),
      edges: [{ from: "Opinion", to: "Knowledge" }],
      outline: [{ text: "Opinion comes first", depth: 0 }],
      signals: {}
    }
    const options = (state: logic.DiagramState): logic.DiagramSceneOptions<Sent> => ({
      key: "diagram",
      label: diagram.label,
      diagram: state,
      outlineOpen: false,
      onToggleOutline: (open) => send(`outline ${open}`)
    })
    const ready = yield* inTerminal((h) => Tui.DiagramScene(h, options({ _tag: "Ready", diagram })))
    expect(ready.root.all(labelled("Opinion"))).toHaveLength(1)
    expect(ready.root.text()).toContain("▼")
    yield* ready.click(logic.outlineDisclosure(options({ _tag: "Ready", diagram })).label)
    expect(ready.root.model()).toEqual(["outline true"])

    const failed = yield* inTerminal((h) => Tui.DiagramScene(h, options({ _tag: "CheckFailed", diagram })))
    expect(failed.root.text()).toContain(logic.DIAGRAM_FAILED)
    expect(failed.root.text()).toContain("Opinion comes first")
  })

  itInTerminal("take a line of code as an answer", function* () {
    const play = yield* inTerminal((h) =>
      Tui.CodeWalk(h, {
        key: "code",
        mode: "read",
        scene: code,
        state: "answering",
        onPress: (line) => send(`line ${line}`)
      })
    )
    yield* play.click("return strength * 2")
    expect(play.root.model()).toEqual(["line 13"])
  })

  itInTerminal("draw a stretch of a timeline heavier, with its words under it", function* () {
    const points = ["Then", "Between", "Now"].map((text) => ({
      id: text,
      text,
      madeBy: "source" as const,
      when: { words: `In ${text}` }
    }))
    const play = yield* inTerminal((h) =>
      Tui.Timeline(h, {
        key: "line",
        now,
        scene: { _tag: "Timeline", label: "Three days", axis: "horizontal", points },
        state: "resting"
      })
    )
    expect(play.root.text()).toMatch(/Then.*Between.*Now/s)
  })
})
