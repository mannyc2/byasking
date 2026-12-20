import { Native } from "@effect/ui-native"
import { TestDevice } from "@effect/ui-native/testing"
import { describe, expect, it } from "@effect/vitest"
import { Effect, Layer, Schema } from "effect"
import { UiSchema, type View } from "effect/ui"
import { Locator, Play, TestHost } from "effect/ui/testing"
import { codeCharacters } from "../src/options/index.ts"
import {
  Announce,
  BarPlot,
  ChoiceGroup,
  CodeField,
  Command,
  Dialog,
  Graph,
  Icon,
  Node,
  Pressable,
  ScreenReaderOnly,
  Switch,
  Text,
  TextField,
  Word
} from "../src/native/index.ts"
import { color, hue } from "../src/native/theme.ts"

const Sent = UiSchema.TaggedEnum({
  Pressed: {},
  Closed: {},
  Typed: { value: Schema.String },
  Picked: { value: Schema.String }
})
type Sent = typeof Sent.Type

const show = (view: (h: Native.H<Sent>) => View.ElementBuilder<Sent, never, any, any>) =>
  Play.make(
    Native.component({ name: "Shown", model: Schema.Array(Sent), message: Sent }).make({
      init: () => [],
      update: ($, message) => [...$.model, message],
      view: (h) => h.view.children(view(h))
    }),
    {}
  )

type Shown = {
  readonly root: {
    readonly get: (l: Locator.Locator) => TestHost.TestNode
    readonly all: (l: Locator.Locator) => ReadonlyArray<TestHost.TestNode>
  }
}
type Element = Extract<TestHost.TestNode, { readonly _tag: "Element" }>

/** The views whose props pass `test`. */
const where = (what: string, test: (props: Readonly<Record<string, unknown>>) => boolean) =>
  Locator.make(what, (root) => Locator.elements(root).filter((node) => node.props !== undefined && test(node.props)))
const named = (name: string) => where(`named ${name}`, (props) => props["accessibilityLabel"] === name)
const isElement = (node: TestHost.TestNode): node is Element => node._tag === "Element"
const element = (play: Shown, locator: Locator.Locator): Element => {
  const node = play.root.get(locator)
  if (!isElement(node)) throw new Error("text, not a view")
  return node
}
const all = (play: Shown, what: string, test: (props: Readonly<Record<string, unknown>>) => boolean) =>
  play.root.all(where(what, test)).filter(isElement)

const onPhone = Effect.provide(Layer.merge(TestHost.layer(), TestDevice.layer("ios")))

describe("the learner's own on iOS", () => {
  it.effect("is never filled, even when it's also a linked idea (decision 23)", () =>
    Effect.gen(function* () {
      const play = yield* show((h) => Node(h, { label: "mine", signal: { link: "link1", state: "own" } }))
      const node = element(play, named("mine"))
      expect(node.props).toMatchObject({ backgroundColor: color.surface, borderStyle: "dashed" })
      expect(node.props["backgroundColor"]).not.toEqual(hue.link1.fill)
      expect(node.props["backgroundColor"]).not.toEqual(hue.own.fill)
    }).pipe(Effect.scoped, onPhone)
  )

  it.effect("is dashed where its edge passes a row, as it is everywhere else (decision 19)", () =>
    Effect.gen(function* () {
      const edge = (from: string, to: string, own = false) => ({
        from,
        to,
        words: `${from} leads to ${to}`,
        ...(own ? { signal: { state: "own" as const } } : {})
      })
      const edges = [edge("a", "b"), edge("b", "c"), edge("a", "c", true)]
      const play = yield* show((h) =>
        h.view.children(
          Graph(h, { label: "Argument", nodes: ["a", "b", "c"], edges }, (node) => Node(h, { label: node }))
        )
      )
      const dashed = all(play, "dashes", (props) => props["overflow"] === "hidden" && props["gap"] === 4)
      expect(dashed).toHaveLength(1)
      expect(dashed[0]?.children[0]?.props).toMatchObject({ height: 6, backgroundColor: hue.own.line })
    }).pipe(Effect.scoped, onPhone)
  )
})

describe("controls on iOS", () => {
  it.effect("draws a switch's thumb in the surface colour, so it shows on the ink track in both themes", () =>
    Effect.gen(function* () {
      const play = yield* show((h) => Switch(h, { label: "Reminders", checked: true, onToggle: () => Sent.Pressed() }))
      const thumb = element(
        play,
        where("switch", (props) => props["thumbColor"] !== undefined)
      )
      expect(thumb.props).toMatchObject({
        thumbColor: color.surface,
        trackColor: { false: color.lineStrong, true: color.action },
        iosBackgroundColor: color.lineStrong
      })
    }).pipe(Effect.scoped, onPhone)
  )

  it.effect("shows an unavailable choice as one, instead of the system's segments", () =>
    Effect.gen(function* () {
      const play = yield* show((h) =>
        ChoiceGroup(h, {
          key: "way",
          label: "Which agent",
          layout: "segmented",
          value: "code",
          choices: [
            { value: "code", label: "Claude Code" },
            { value: "web", label: "Claude", disabled: true }
          ],
          onPick: (value) => Sent.Picked({ value })
        })
      )
      expect(element(play, named("Claude")).props).toMatchObject({
        role: "radio",
        accessibilityState: { disabled: true }
      })
      expect(element(play, named("Claude")).handlers["press"]).toBeUndefined()
    }).pipe(Effect.scoped, onPhone)
  )

  it.effect("lets Return start a new line in a long answer, instead of sending", () =>
    Effect.gen(function* () {
      const field = (multiline: boolean) =>
        show((h) =>
          TextField(h, {
            key: "answer",
            label: "Your answer",
            value: "",
            multiline,
            onUpdate: (value) => Sent.Typed({ value }),
            onSubmit: () => Sent.Pressed()
          })
        )
      const long = element(yield* field(true), named("Your answer"))
      expect(long.props["returnKeyType"]).toBeUndefined()
      expect(long.handlers["submit"]).toBeUndefined()
      const short = element(yield* field(false), named("Your answer"))
      expect(short.props["returnKeyType"]).toBe("send")
    }).pipe(Effect.scoped, onPhone)
  )

  it.effect("keeps only the letters and digits of a pasted code, as the web's boxes do", () =>
    Effect.gen(function* () {
      expect(codeCharacters("ab-12 cd!", 6)).toBe("AB12CD")
      expect(codeCharacters("abcdefgh", 6)).toBe("ABCDEF")
      const play = yield* show((h) =>
        CodeField(h, { key: "code", label: "Code", value: "", length: 6, onUpdate: (value) => Sent.Typed({ value }) })
      )
      yield* play.fire(named("Code"), "input", { value: "ab-12 cd" })
      expect(play.root.model()).toEqual([Sent.Typed({ value: "AB12CD" })])
    }).pipe(Effect.scoped, onPhone)
  )

  it.effect("leaves a bar that can't be pressed out of what can be picked", () =>
    Effect.gen(function* () {
      const play = yield* show((h) =>
        BarPlot(h, { label: "Reviews this week", bars: [{ key: "mon", value: 3, words: "Monday, 3 reviews" }] })
      )
      expect(element(play, named("Monday, 3 reviews")).props["accessibilityState"]).toBeUndefined()
    }).pipe(Effect.scoped, onPhone)
  )
})

describe("what VoiceOver reads on iOS", () => {
  it.effect("reads an icon only when it has a name of its own", () =>
    Effect.gen(function* () {
      const play = yield* show((h) =>
        h.view.children(Icon(h, { name: "notice", label: "Warning" }), Icon(h, { name: "check" }))
      )
      expect(element(play, named("Warning")).props).toMatchObject({ accessible: true, role: "img" })
      const silent = all(play, "hidden", (props) => props["accessibilityElementsHidden"] === true)
      expect(silent.map((node) => node.props["accessible"])).toEqual([false])
    }).pipe(Effect.scoped, onPhone)
  )

  it.effect("speaks from more than one place in a view, each with its own key", () =>
    Effect.gen(function* () {
      const device = yield* TestDevice.TestDevice
      yield* show((h) =>
        h.view.children(
          Command(h, { label: "Add the tutor", command: "claude mcp add", copied: true, onCopy: Sent.Pressed() }),
          Announce(h, { key: "arrived", text: "Claude Code is connected" })
        )
      )
      expect(device.log().map((entry) => (entry._tag === "Announce" ? entry.announcement : ""))).toEqual(
        expect.arrayContaining(["Copied", "Claude Code is connected"])
      )
    }).pipe(Effect.scoped, onPhone)
  )

  it.effect("keeps text only it reads off the screen", () =>
    Effect.gen(function* () {
      const play = yield* show((h) => ScreenReaderOnly(h).children("Step 2 of the argument"))
      const words = element(
        play,
        where("only read", (props) => props["position"] === "absolute")
      )
      expect(words.props["left"]).toBeLessThan(-1000)
    }).pipe(Effect.scoped, onPhone)
  )

  it.effect("lets a word already said take its paragraph's tone", () =>
    Effect.gen(function* () {
      const play = yield* show((h) =>
        Text(h, { tone: "quiet" }).children(Word(h, "said").children("Said "), Word(h, "waiting").children("next"))
      )
      const tints = play.root
        .all(Locator.make("text", (root) => Locator.elements(root).filter((node) => node.tag === "text")))
        .filter(isElement)
        .map((node) => node.props["color"])
      // The paragraph's quiet tone, then the said word with none of its own, then the waiting one.
      expect(tints).toEqual([color.textQuiet, undefined, color.textWaiting])
    }).pipe(Effect.scoped, onPhone)
  )
})

describe("Dialog on iOS", () => {
  const confirm = (locked: boolean) =>
    show((h) =>
      Dialog(
        h,
        {
          key: "delete",
          open: true,
          title: "Delete Meno?",
          description: "You can't undo this.",
          locked,
          cancel: { label: "Cancel", onPress: Sent.Closed() },
          onClose: Sent.Closed()
        },
        Text(h).children("214 reviews"),
        [Pressable(h, { label: "Delete the course", emphasis: "danger", onPress: Sent.Pressed() })]
      )
    )
  const modal = Locator.make("modal", (root) => Locator.elements(root).filter((node) => node.tag === "modal"))

  it.effect("puts Cancel first, and says what it means under the title", () =>
    Effect.gen(function* () {
      const play = yield* confirm(false)
      yield* play.expect(Locator.text("You can't undo this.")).toExist()
      const actions = all(play, "buttons", (props) => props["role"] === "button").map(
        (node) => node.props["accessibilityLabel"]
      )
      expect(actions).toEqual(["Cancel", "Delete the course"])
    }).pipe(Effect.scoped, onPhone)
  )

  it.effect("answers the system's close request only while it isn't locked", () =>
    Effect.gen(function* () {
      const open = yield* confirm(false)
      yield* open.fire(modal, "requestClose", {})
      expect(open.root.model()).toEqual([Sent.Closed()])

      const locked = yield* confirm(true)
      yield* locked.fire(modal, "requestClose", {})
      yield* locked.expectIgnored()
      expect(locked.root.model()).toEqual([])
    }).pipe(Effect.scoped, onPhone)
  )
})
