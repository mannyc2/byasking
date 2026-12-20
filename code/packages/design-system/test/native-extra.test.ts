import { Native } from "@effect/ui-native"
import { TestDevice } from "@effect/ui-native/testing"
import { describe, expect, it } from "@effect/vitest"
import { DateTime, Effect, Layer, Schema } from "effect"
import { UiSchema, type View } from "effect/ui"
import { Locator, Play, TestHost } from "effect/ui/testing"
import {
  DateField,
  FileDrop,
  fileProblem,
  pickedFiles,
  readDate,
  SelectField,
  sizeWords,
  Slider,
  stepSlider,
  stepTime,
  takesWords,
  TimeField
} from "../src/native/entryExtra.ts"
import { dark, light } from "../src/tokens.ts"

const Sent = UiSchema.TaggedEnum({
  Dated: { iso: Schema.NullOr(Schema.String) },
  Timed: { time: Schema.NullOr(Schema.String) },
  Picked: { value: Schema.String },
  Toggled: { open: Schema.Boolean },
  Moved: { value: Schema.Finite },
  Chose: {},
  Cleared: {},
  Took: { name: Schema.String },
  Refused: { problem: Schema.String }
})
type Sent = typeof Sent.Type

/** Draws one view on a simulated iPhone, and keeps what it sends. */
const show = (view: (h: Native.H<Sent>) => View.ElementBuilder<Sent, never, any, any>) =>
  Play.make(
    Native.component({ name: "Shown", model: Schema.Array(Sent), message: Sent }).make({
      init: () => [],
      update: ($, message) => [...$.model, message],
      view: (h) => h.view.children(view(h))
    }),
    {}
  )

const named = (name: string) =>
  Locator.make(`view named ${JSON.stringify(name)}`, (root) =>
    Locator.elements(root).filter((node) => node.props?.["accessibilityLabel"] === name)
  )

type Play = { readonly root: { readonly get: (locator: Locator.Locator) => TestHost.TestNode } }

const viewNamed = (play: Play, name: string): TestHost.TestElement => {
  const node = play.root.get(named(name))
  if (node._tag === "Text") throw new Error(`${name} is text, not a view`)
  return node
}

/** Every view under `node`, itself first. */
const within = (node: TestHost.TestNode): ReadonlyArray<TestHost.TestElement> =>
  node._tag === "Text" ? [] : [node, ...node.children.flatMap(within)]

/** The test host keeps a view's style with its props. */
const styleOf = (node: TestHost.TestElement): Record<string, unknown> => node.props

/** A colour iOS draws from the theme: the token's light and dark values as one pair. */
const pair = (role: keyof typeof light.neutral) =>
  expect.objectContaining({ dynamic: { light: light.neutral[role], dark: dark.neutral[role] } })

const onPhone = Effect.provide(Layer.merge(TestHost.layer(), TestDevice.layer("ios")))

const iso = (day: DateTime.Utc | null) => Sent.Dated({ iso: day === null ? null : DateTime.formatIsoDateUtc(day) })
const birthday = DateTime.makeUnsafe("2010-04-30T00:00:00Z")

describe("DateField on iOS", () => {
  it("reads whole ISO days only", () => {
    expect(readDate("")).toBeNull()
    expect(readDate(" 2010-04-30 ")).toEqual(birthday)
    expect(readDate("2010-02-30")).toBeUndefined()
    expect(readDate("30/04/2010")).toBeUndefined()
  })

  it.effect("names itself, hints at the order, and sends a day when editing ends", () =>
    Effect.gen(function* () {
      const play = yield* show((h) => DateField(h, { key: "born", label: "Date of birth", value: null, onCommit: iso }))
      const input = viewNamed(play, "Date of birth")
      expect(input.props).toMatchObject({
        accessibilityHint: "Year, month and day, as 2010-04-30",
        defaultValue: "",
        keyboardType: "numbers-and-punctuation",
        editable: true
      })
      yield* play.fire(named("Date of birth"), "endEditing", { value: "2010-02-30" })
      yield* play.expectIgnored()
      yield* play.fire(named("Date of birth"), "endEditing", { value: "2010-04-30" })
      yield* play.fire(named("Date of birth"), "submit", { value: "" })
      expect(play.root.model()).toEqual([Sent.Dated({ iso: "2010-04-30" }), Sent.Dated({ iso: null })])
    }).pipe(Effect.scoped, onPhone)
  )

  it.effect("shows the saved day and says what's wrong", () =>
    Effect.gen(function* () {
      const error = "Enter a day in the past"
      const play = yield* show((h) =>
        DateField(h, { key: "born", label: "Date of birth", value: birthday, error, disabled: true, onCommit: iso })
      )
      expect(viewNamed(play, "Date of birth").props).toMatchObject({
        defaultValue: "2010-04-30",
        accessibilityHint: error,
        editable: false
      })
      yield* play.expect(Locator.text(error)).toExist()
      expect(styleOf(viewNamed(play, "Date of birth"))["borderColor"]).toEqual(pair("text"))
    }).pipe(Effect.scoped, onPhone)
  )
})

describe("TimeField on iOS", () => {
  const time = (value: string | null, disabled = false) =>
    show((h) =>
      TimeField(h, { key: "nudge", label: "Nudge time", value, disabled, onCommit: (t) => Sent.Timed({ time: t }) })
    )

  it("turns its wheels round the clock", () => {
    expect(stepTime("23:00", "hour", 1)).toBe("00:00")
    expect(stepTime("00:30", "hour", -1)).toBe("23:30")
    expect(stepTime("08:07", "minute", 1)).toBe("08:10")
    expect(stepTime("08:07", "minute", -1)).toBe("08:05")
    expect(stepTime("08:55", "minute", 1)).toBe("08:00")
    expect(stepTime(null, "hour", 1)).toBe("10:00")
  })

  it.effect("adjusts hours and minutes with VoiceOver and the buttons", () =>
    Effect.gen(function* () {
      const play = yield* time("08:30")
      const hour = viewNamed(play, "Nudge time, hour")
      expect(hour.props).toMatchObject({
        role: "slider",
        accessible: true,
        accessibilityValue: { text: "08" },
        accessibilityActions: [{ name: "increment" }, { name: "decrement" }]
      })
      yield* play.fire(named("Nudge time, hour"), "accessibilityAction", { actionName: "increment" })
      yield* play.fire(named("Nudge time, minute"), "accessibilityAction", { actionName: "decrement" })
      yield* play.fire(named("Nudge time, minute"), "accessibilityAction", { actionName: "magicTap" })
      yield* play.expectIgnored()
      yield* play.fire(named("Clear"), "press", { x: 0, y: 0 })
      expect(play.root.model()).toEqual([
        Sent.Timed({ time: "09:30" }),
        Sent.Timed({ time: "08:25" }),
        Sent.Timed({ time: null })
      ])
      // The − and + are for fingers: VoiceOver adjusts the value instead.
      const hidden = within(play.root.get(named("Nudge time, hour")).parent!).filter(
        (node) => node.props["accessibilityElementsHidden"] === true
      )
      expect(hidden).toHaveLength(2)
    }).pipe(Effect.scoped, onPhone)
  )

  it.effect("offers to set a cleared time, and does nothing while disabled", () =>
    Effect.gen(function* () {
      const play = yield* time(null)
      yield* play.fire(named("Set nudge time"), "press", { x: 0, y: 0 })
      expect(play.root.model()).toEqual([Sent.Timed({ time: "09:00" })])
      const off = yield* time("07:00", true)
      yield* off.fire(named("Nudge time, hour"), "accessibilityAction", { actionName: "increment" })
      yield* off.expectIgnored()
      expect(off.root.model()).toEqual([])
      expect(viewNamed(off, "Nudge time, hour").props["accessibilityState"]).toEqual({ disabled: true })
    }).pipe(Effect.scoped, onPhone)
  )
})

describe("SelectField on iOS", () => {
  const voices = [
    { value: "warm", label: "Warm" },
    { value: "plain", label: "Plain" },
    { value: "brisk", label: "Brisk" }
  ] as const
  const select = (open: boolean, withToggle = true) =>
    show((h) =>
      SelectField(h, {
        key: "voice",
        label: "Tutor voice",
        value: "plain",
        choices: voices,
        open,
        onPick: (value) => Sent.Picked({ value }),
        ...(withToggle ? { onToggle: (open: boolean) => Sent.Toggled({ open }) } : {})
      })
    )

  it.effect("shows the current choice as a badge and opens its list", () =>
    Effect.gen(function* () {
      const play = yield* select(false)
      expect(viewNamed(play, "Tutor voice").props).toMatchObject({
        role: "button",
        accessibilityValue: { text: "Plain" },
        accessibilityHint: "Opens the list",
        accessibilityState: { expanded: false, disabled: false }
      })
      yield* play.expect(Locator.text("Plain")).toExist()
      yield* play.expect(Locator.text("Brisk")).toBeAbsent()
      yield* play.fire(named("Tutor voice"), "press", { x: 0, y: 0 })
      expect(play.root.model()).toEqual([Sent.Toggled({ open: true })])
    }).pipe(Effect.scoped, onPhone)
  )

  it.effect("lists the choices over the screen, checks the current one, and picks", () =>
    Effect.gen(function* () {
      const play = yield* select(true)
      expect(viewNamed(play, "Plain").props).toMatchObject({ role: "radio", accessibilityState: { checked: true } })
      expect(viewNamed(play, "Brisk").props).toMatchObject({ role: "radio", accessibilityState: { checked: false } })
      yield* play.fire(named("Brisk"), "press", { x: 0, y: 0 })
      yield* play.fire(named("Cancel"), "press", { x: 0, y: 0 })
      expect(play.root.model()).toEqual([Sent.Picked({ value: "brisk" }), Sent.Toggled({ open: false })])
    }).pipe(Effect.scoped, onPhone)
  )

  it.effect("without a way to open, draws its choices in place", () =>
    Effect.gen(function* () {
      const play = yield* select(false, false)
      expect(viewNamed(play, "Tutor voice").props["role"]).toBe("radiogroup")
      yield* play.fire(named("Warm"), "press", { x: 0, y: 0 })
      expect(play.root.model()).toEqual([Sent.Picked({ value: "warm" })])
    }).pipe(Effect.scoped, onPhone)
  )
})

describe("Slider on iOS", () => {
  const pace = { value: 250, min: 150, max: 400, step: 25 }
  const slider = (disabled = false) =>
    show((h) =>
      Slider(h, {
        key: "pace",
        label: "Reading pace",
        ...pace,
        words: "250 words a minute",
        marks: [
          { at: 150, label: "Slower" },
          { at: 250, label: "Usual" },
          { at: 400, label: "Faster" }
        ],
        disabled,
        onMove: (value) => Sent.Moved({ value })
      })
    )

  it("steps on its steps and stays on its range", () => {
    expect(stepSlider(pace, 1)).toBe(275)
    expect(stepSlider({ ...pace, value: 390 }, 1)).toBe(400)
    expect(stepSlider({ ...pace, value: 150 }, -1)).toBe(150)
    expect(stepSlider({ value: 0.3, min: 0, max: 1, step: 0.1 }, 1)).toBe(0.4)
  })

  it.effect("is adjustable, says its words, and moves a step each way", () =>
    Effect.gen(function* () {
      const play = yield* slider()
      expect(viewNamed(play, "Reading pace").props).toMatchObject({
        role: "slider",
        accessibilityValue: { min: 150, max: 400, now: 250, text: "250 words a minute" }
      })
      yield* play.expect(Locator.text("Usual")).toExist()
      yield* play.fire(named("Reading pace"), "accessibilityAction", { actionName: "increment" })
      yield* play.fire(named("Reading pace"), "accessibilityAction", { actionName: "decrement" })
      expect(play.root.model()).toEqual([Sent.Moved({ value: 275 }), Sent.Moved({ value: 225 })])
    }).pipe(Effect.scoped, onPhone)
  )

  it.effect("fills the track to its value and ignores VoiceOver while disabled", () =>
    Effect.gen(function* () {
      const play = yield* slider(true)
      const widths = within(viewNamed(play, "Reading pace")).map((node) => styleOf(node)["width"])
      expect(widths).toContain("40%")
      yield* play.fire(named("Reading pace"), "accessibilityAction", { actionName: "increment" })
      yield* play.expectIgnored()
      expect(play.root.model()).toEqual([])
    }).pipe(Effect.scoped, onPhone)
  )
})

describe("FileDrop on iOS", () => {
  const notes = { name: "Notes.PDF", type: "application/pdf", bytes: 2_500_000 }
  const limits = { accept: [".pdf", "text/plain"], maxMegabytes: 10 }
  const drop = (chosen: boolean) =>
    show((h) =>
      FileDrop(h, {
        key: "source",
        label: "Source",
        prompt: "Add a PDF or a text file",
        ...limits,
        onChoose: Sent.Chose(),
        ...(chosen ? { chosen: { file: notes, onClear: Sent.Cleared() } } : {}),
        onPick: (file) => Sent.Took({ name: file.name }),
        onReject: (problem) => Sent.Refused({ problem })
      })
    )

  it("checks what the picker gives as the web's drop does", () => {
    expect(fileProblem(limits, [notes])).toBeUndefined()
    expect(fileProblem(limits, [{ name: "a.txt", type: "text/plain", bytes: 10 }])).toBeUndefined()
    expect(fileProblem(limits, [notes, notes])).toBe("too-many-files")
    expect(fileProblem(limits, [{ name: "a.png", type: "image/png", bytes: 10 }])).toBe("invalid-type")
    expect(fileProblem(limits, [{ ...notes, bytes: 11 * 1024 * 1024 }])).toBe("file-too-large")
    expect(fileProblem({ accept: ["image/*"] }, [{ name: "a.png", type: "image/png", bytes: 10 }])).toBeUndefined()
    const o = { ...limits, onPick: (file: typeof notes) => file.name, onReject: (problem: string) => problem }
    expect(pickedFiles(o, [notes])).toBe("Notes.PDF")
    expect(pickedFiles(o, [])).toBeUndefined()
    expect(takesWords(limits)).toBe("PDF, PLAIN, up to 10 MB")
    expect(sizeWords(2_500_000)).toBe("2.4 MB")
    expect(sizeWords(300)).toBe("1 KB")
  })

  it.effect("opens the picker from a button that says what it takes", () =>
    Effect.gen(function* () {
      const play = yield* drop(false)
      yield* play.expect(Locator.text("Add a PDF or a text file")).toExist()
      yield* play.expect(Locator.text("PDF, PLAIN, up to 10 MB")).toExist()
      expect(viewNamed(play, "Choose a file").props).toMatchObject({
        role: "button",
        accessibilityHint: "PDF, PLAIN, up to 10 MB"
      })
      yield* play.fire(named("Choose a file"), "press", { x: 0, y: 0 })
      expect(play.root.model()).toEqual([Sent.Chose()])
    }).pipe(Effect.scoped, onPhone)
  )

  it.effect("sums up the chosen file and lets it go", () =>
    Effect.gen(function* () {
      const play = yield* drop(true)
      yield* play.expect(Locator.text("Notes.PDF")).toExist()
      expect(viewNamed(play, "Notes.PDF, 2.4 MB").props["accessible"]).toBe(true)
      yield* play.expect(Locator.text("Choose a file")).toBeAbsent()
      yield* play.fire(named("Remove"), "press", { x: 0, y: 0 })
      expect(play.root.model()).toEqual([Sent.Cleared()])
    }).pipe(Effect.scoped, onPhone)
  )
})

describe("the extra fields in both themes", () => {
  for (const scheme of ["light", "dark"] as const) {
    it.effect(`draw with the theme's token pairs while iOS is ${scheme}`, () =>
      Effect.gen(function* () {
        const device = yield* TestDevice.TestDevice
        device.setColorScheme(scheme)
        const play = yield* show((h) =>
          h.view.children(
            DateField(h, { key: "d", label: "Day", value: null, onCommit: iso }),
            TimeField(h, { key: "t", label: "Time", value: "08:00", onCommit: (time) => Sent.Timed({ time }) }),
            SelectField(h, {
              key: "s",
              label: "Voice",
              value: "a",
              choices: [{ value: "a", label: "A" }],
              onPick: (value) => Sent.Picked({ value }),
              onToggle: (open) => Sent.Toggled({ open })
            }),
            Slider(h, {
              key: "p",
              label: "Pace",
              value: 1,
              min: 0,
              max: 2,
              step: 1,
              words: "Usual",
              onMove: (value) => Sent.Moved({ value })
            }),
            FileDrop(h, {
              key: "f",
              label: "File",
              prompt: "Add one",
              onChoose: Sent.Chose(),
              onPick: (file) => Sent.Took({ name: file.name }),
              onReject: (problem) => Sent.Refused({ problem })
            })
          )
        )
        // The fields never ask which theme is on: each colour is the pair iOS resolves as it draws.
        for (const field of ["Day", "Voice", "Choose a file"]) {
          expect(styleOf(viewNamed(play, field))).toMatchObject({
            borderColor: pair("lineStrong"),
            backgroundColor: pair("surface"),
            color: pair("text")
          })
        }
        const fills = within(viewNamed(play, "Pace")).map((node) => styleOf(node)["backgroundColor"])
        expect(fills).toContainEqual(pair("action"))
        expect(device.log().filter((entry) => entry._tag === "SetColorScheme")).toEqual([])
      }).pipe(Effect.scoped, onPhone)
    )
  }
})
