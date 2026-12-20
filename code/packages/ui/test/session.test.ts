import { Native } from "@effect/ui-native"
import { TestDevice } from "@effect/ui-native/testing"
import { describe, expect, it } from "@effect/vitest"
import { Effect, Layer, Schema } from "effect"
import { UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing"
import { Locator, Play, TestHost } from "effect/ui/testing"
import {
  answerBar,
  canSend,
  captionParts,
  captionText,
  isCorrected,
  isRevealing,
  spokenCaption,
  itemMenu,
  stepDots,
  StatedGuessMessage,
  type StatedGuessModel,
  type StatedGuessProps
} from "../src/logic.ts"
import * as native from "../src/native.ts"
import { StatedGuessComponent } from "../src/web.ts"
import * as web from "../src/web.ts"

describe("Caption", () => {
  const says = ["It rests on ", { text: "the first premise", signal: { link: "link1" } }, ", you see."] as const

  it("counts words across phrases, and a comma with the word it follows", () => {
    const states = (revealed: number) =>
      captionParts({ says, revealed }).map(({ words }) => words.map(({ state }) => state))
    expect(states(6)).toEqual([
      ["said", "said", "said"],
      ["said", "said", "current"],
      ["current", "waiting", "waiting"]
    ])
    expect(states(0).flat()).not.toContain("current")
    expect(states(8).flat()).not.toContain("waiting")
  })

  it("marks a phrase once the last of its words is out", () => {
    const marked = (revealed: number) => captionParts({ says, revealed })[1]?.signal
    expect([marked(5), marked(6)]).toEqual([undefined, { link: "link1" }])
  })

  it("lets out no space before the first word, and marks no phrase that is only space", () => {
    const spaced = [" ", { text: " ", signal: { state: "own" } }, { text: "it", signal: { link: "link2" } }] as const
    const parts = captionParts({ says: spaced, revealed: 0 })
    expect(parts.flatMap(({ words }) => words.map(({ state }) => state))).toEqual(["waiting", "waiting", "waiting"])
    expect(captionParts({ says: spaced, revealed: 1 }).map(({ signal }) => signal)).toEqual([
      undefined,
      undefined,
      { link: "link2" }
    ])
  })

  it("tells VoiceOver what a mark means once it's out", () => {
    expect(spokenCaption({ says, revealed: 5 })).toBe("It rests on the first premise, you see.")
    expect(spokenCaption({ says })).toBe("It rests on the first premise (first linked idea), you see.")
  })

  it("loses no space or word, and knows when it's all out", () => {
    const drawn = captionParts({ says }).flatMap(({ words }) => words.map(({ text }) => text))
    expect(drawn.join("")).toBe(captionText({ says }))
    expect([{ says }, { says, revealed: 8 }, { says, revealed: 7 }].map(isRevealing)).toEqual([false, false, true])
  })
})

describe("StatedGuess", () => {
  const props: StatedGuessProps = {
    lead: "I read your example as",
    value: "half",
    readings: [
      { value: "half", words: "half knowing" },
      { value: "knowing", words: "knowing" }
    ]
  }
  const choosing: StatedGuessModel = { choosing: true, before: null }
  const send = (model: StatedGuessModel, message: typeof StatedGuessMessage.Type, value = "half") => {
    const next = StatedGuessComponent.update(model, message, { ...props, value })
    return { model: next.model, changed: next.events.map((event) => event.value) }
  }

  it("tells the page about a change, and takes it back with Undo", () => {
    const picked = send(choosing, StatedGuessMessage.PickedReading({ value: "knowing" }))
    expect(picked).toEqual({ model: { choosing: false, before: "half" }, changed: ["knowing"] })
    expect(isCorrected(picked.model, { ...props, value: "knowing" })).toBe(true)
    const undone = send(picked.model, StatedGuessMessage.PressedUndo(), "knowing")
    expect(undone).toEqual({ model: { choosing: false, before: null, undone: true }, changed: ["half"] })
  })

  it("has nothing to undo once the page has put the old reading back", () => {
    // The page couldn't save "knowing", so the reading is "half" again while `before` still says "half".
    expect(send({ choosing: false, before: "half" }, StatedGuessMessage.PressedUndo(), "half")).toEqual({
      model: { choosing: false, before: "half" },
      changed: []
    })
  })

  it("changes nothing for the reading it already has, or for Cancel", () => {
    const stated = { model: { choosing: false, before: null }, changed: [] }
    expect(send(choosing, StatedGuessMessage.PickedReading({ value: "half" }))).toEqual(stated)
    expect(send(choosing, StatedGuessMessage.PressedCancel())).toEqual(stated)
  })

  it("isn't the learner's own when the page couldn't save it and put the old reading back", () => {
    expect(isCorrected({ choosing: false, before: "half" }, props)).toBe(false)
  })
})

describe("the rest of the session's pieces", () => {
  it("sends words or a pressed part, and nothing twice", () => {
    const selection = { text: "Premise 3", onClear: undefined }
    expect(canSend({ value: "  " })).toBe(false)
    expect(canSend({ value: "Because" })).toBe(true)
    expect(canSend({ value: "", selection })).toBe(true)
    expect(canSend({ value: "Because", selection, sending: true })).toBe(false)
    // Return goes through the same check, and the handler never comes and goes: that would swap the field out mid-word.
    const onReturn = (value: string) =>
      answerBar({
        key: "a",
        label: "",
        placeholder: "",
        value,
        onUpdate: () => "typed",
        onSubmit: "sent"
      }).field.onSubmit?.()
    expect([onReturn(""), onReturn("Because")]).toEqual([undefined, "sent"])
  })

  it("can't send nothing, and keeps what was pressed while it sends", () => {
    const bar = (value: string, sending: boolean) =>
      answerBar({
        key: "a",
        label: "",
        placeholder: "",
        value,
        sending,
        selection: { text: "Premise 3", onClear: "cleared" },
        onUpdate: () => "typed",
        onSubmit: "sent"
      })
    expect([bar("", false), bar("Because", false), bar("Because", true)].map(({ send }) => send.disabled)).toEqual([
      false,
      false,
      true
    ])
    expect(
      answerBar({ key: "a", label: "", placeholder: "", value: " ", onUpdate: () => 0, onSubmit: 1 }).send
    ).toEqual({ label: "Send", emphasis: "plain", disabled: true })
    expect(bar("Because", true).clear).toMatchObject({ label: "Leave it out", disabled: true })
    expect(bar("Because", true).clear?.onPress).toBeUndefined()
    expect(bar("Because", false).clear?.onPress).toBe("cleared")
  })

  it("offers why only for what the tutor put there", () => {
    const actions = (made: "tutor" | "learner" | "source") =>
      itemMenu({ key: "k", name: "it", made, open: false, onToggle: () => 0, onPick: () => 0 }).items.map(
        ({ value }) => value
      )
    expect([actions("tutor"), actions("learner"), actions("source")]).toEqual([
      ["why", "not-meant", "remove"],
      ["edit", "remove"],
      ["passage"]
    ])
  })

  it("names each step and knows the ones shown", () => {
    expect(stepDots({ count: 3, current: 1 })).toEqual([
      { label: "Step 1 of 3", state: "past" },
      { label: "Step 2 of 3", state: "current" },
      { label: "Step 3 of 3", state: "later" }
    ])
  })
})

const Bar = UiSchema.TaggedEnum({ Typed: { value: Schema.String }, Sent: {}, Cleared: {} })
type Bar = typeof Bar.Type
const barPage = {
  name: "Page",
  props: Schema.Struct({ value: Schema.String, sending: Schema.Boolean }),
  model: Schema.Array(Bar),
  message: Bar
}
const barOptions = ({ sending, value }: { readonly value: string; readonly sending: boolean }) => ({
  key: "answer",
  label: "Your answer",
  placeholder: "Say why",
  value,
  sending,
  selection: { text: "Premise 3", onClear: Bar.Cleared() },
  onUpdate: (typed: string) => Bar.Typed({ value: typed }),
  onSubmit: Bar.Sent()
})

describe("AnswerBar on the web", () => {
  const WebBar = Html.component(barPage).make({
    init: () => [],
    update: ($, message) => [...$.model, message],
    view: (h) => web.AnswerBar(h, barOptions(h.props))
  })
  const button = (name: string) => HtmlLocator.role("button", { name })

  it.effect("has Send pressable only with something to send", () =>
    Effect.gen(function* () {
      const empty = yield* HtmlPlay.make(WebBar, { value: "", sending: false })
      // A part was pressed, which is an answer by itself.
      yield* empty.expect(button("Send")).toHaveAttributes({ "aria-disabled": false })
      const play = yield* HtmlPlay.make(WebBar, { value: "Because", sending: false })
      yield* play.click(button("Send"))
      expect(play.root.model()).toEqual([Bar.Sent()])
    }).pipe(Effect.scoped, Effect.provide(TestHost.layer()))
  )

  it.effect("locks Send and what was pressed while it sends", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(WebBar, { value: "Because", sending: true })
      yield* play.expect(button("Sending")).toHaveAttributes({ "aria-disabled": "true" })
      yield* play.expect(button("Leave it out")).toHaveAttributes({ "aria-disabled": "true" })
      expect(play.root.model()).toEqual([])
    }).pipe(Effect.scoped, Effect.provide(TestHost.layer()))
  )
})

describe("AnswerBar on iOS", () => {
  const IosBar = Native.component(barPage).make({
    init: () => [],
    update: ($, message) => [...$.model, message],
    view: (h) => native.AnswerBar(h, { ...barOptions(h.props), selection: undefined })
  })
  const named = (name: string) =>
    Locator.make(`view named ${name}`, (root) =>
      Locator.elements(root).filter((node) => node.props?.["accessibilityLabel"] === name)
    )

  it.effect("has Send disabled with nothing typed", () =>
    Effect.gen(function* () {
      const play = yield* Play.make(IosBar, { value: "  ", sending: false })
      expect(play.root.get(named("Send")).props?.["accessibilityState"]).toMatchObject({ disabled: true })
    }).pipe(Effect.scoped, Effect.provide(Layer.merge(TestHost.layer(), TestDevice.layer("ios"))))
  )
})

const Guess = UiSchema.TaggedEnum({ Changed: { value: Schema.String } })
const guessPage = { name: "Page", model: Schema.String, message: Guess }
const guessOptions = (value: string) => ({
  key: "guess",
  lead: "I read your example as",
  value,
  readings: [
    { value: "half", words: "half knowing" },
    { value: "knowing", words: "knowing" }
  ],
  onChange: (changed: string) => Guess.Changed({ value: changed })
})

describe("StatedGuess on the web", () => {
  const WebGuess = Html.component(guessPage).make({
    init: () => "half",
    update: (_, { value }) => value,
    view: (h, value) => h.div.children(web.StatedGuess(h, guessOptions(value)))
  })
  const said = Locator.className("p-sr")

  it.effect("keeps the sentence while choosing, and says the reading Undo went back to", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(WebGuess, {})
      yield* play.expect(said).toHaveText("")
      yield* play.click("Change")
      yield* play.expect(Locator.text("I read your example as half knowing.")).toExist()
      yield* play.click("Knowing")
      yield* play.expect(said).toHaveText("I read your example as knowing.")
      yield* play.click("Undo")
      yield* play.expect(said).toHaveText("I read your example as half knowing.")
      yield* play.expect(Locator.text("Undo")).toHaveCount(0)
    }).pipe(Effect.scoped, Effect.provide(TestHost.layer()))
  )
})

describe("StatedGuess on iOS", () => {
  const IosGuess = Native.component(guessPage).make({
    init: () => "half",
    update: (_, { value }) => value,
    view: (h, value) => h.view.children(native.StatedGuess(h, guessOptions(value)))
  })
  const named = (name: string) =>
    Locator.make(`view named ${name}`, (root) =>
      Locator.elements(root).filter((node) => node.props?.["accessibilityLabel"] === name)
    )
  const press = { x: 0, y: 0 }

  it.effect("has VoiceOver say the reading Undo went back to", () =>
    Effect.gen(function* () {
      const device = yield* TestDevice.TestDevice
      const play = yield* Play.make(IosGuess, {})
      yield* play.fire(named("Change"), "press", press)
      yield* play.fire(named("Knowing"), "press", press)
      yield* play.fire(named("Undo"), "press", press)
      expect(device.log()).toEqual([
        { _tag: "Announce", announcement: "I read your example as knowing." },
        { _tag: "Announce", announcement: "I read your example as half knowing." }
      ])
    }).pipe(Effect.scoped, Effect.provide(Layer.merge(TestHost.layer(), TestDevice.layer("ios"))))
  )
})
