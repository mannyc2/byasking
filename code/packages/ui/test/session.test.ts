import { describe, expect, it } from "@effect/vitest"
import {
  answerBar,
  canSend,
  captionParts,
  captionText,
  isCorrected,
  isRevealing,
  itemMenu,
  stepDots,
  StatedGuessMessage,
  type StatedGuessModel,
  type StatedGuessProps
} from "../src/logic.ts"
import { StatedGuessComponent } from "../src/web.ts"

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
    expect(undone).toEqual({ model: { choosing: false, before: null }, changed: ["half"] })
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
