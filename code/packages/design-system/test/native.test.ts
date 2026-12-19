import { Native } from "@effect/ui-native"
import { TestDevice } from "@effect/ui-native/testing"
import { describe, expect, it } from "@effect/vitest"
import { Effect, Layer, Schema } from "effect"
import { UiSchema, type View } from "effect/ui"
import { Locator, Play, TestHost } from "effect/ui/testing"
import { State } from "../src/options/index.ts"
import { Code, CodeLine, Grid, Node, Pressable, Scene, Text, TextField, Token } from "../src/native/index.ts"
import { hue } from "../src/native/theme.ts"

const Sent = UiSchema.TaggedEnum({ Pressed: {}, Typed: { value: Schema.String } })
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

/** The view VoiceOver calls `name`. */
const named = (name: string) =>
  Locator.make(`view named ${JSON.stringify(name)}`, (root) =>
    Locator.elements(root).filter((node) => node.props?.["accessibilityLabel"] === name)
  )
/** The props and children of the view VoiceOver calls `name`. */
const viewNamed = (
  play: { readonly root: { readonly get: (locator: Locator.Locator) => TestHost.TestNode } },
  name: string
) => {
  const node = play.root.get(named(name))
  if (node._tag === "Text") throw new Error(`${name} is text, not a view`)
  return node
}

const childrenOf = (node: TestHost.TestNode) => (node._tag === "Text" ? [] : node.children)

const onPhone = Effect.provide(Layer.merge(TestHost.layer(), TestDevice.layer("ios")))

describe("Pressable on iOS", () => {
  it.effect("says its label and sends its message", () =>
    Effect.gen(function* () {
      const play = yield* show((h) => Pressable(h, { label: "Start review", pressed: true, onPress: Sent.Pressed() }))
      yield* play.expect(Locator.text("Start review")).toExist()
      expect(viewNamed(play, "Start review").props).toMatchObject({
        role: "button",
        accessibilityState: { disabled: false, selected: true }
      })
      yield* play.fire(named("Start review"), "press", { x: 0, y: 0 })
      expect(play.root.model()).toEqual([Sent.Pressed()])
    }).pipe(Effect.scoped, onPhone)
  )

  it.effect("sends nothing while disabled", () =>
    Effect.gen(function* () {
      const play = yield* show((h) => Pressable(h, { label: "Send", disabled: true, onPress: Sent.Pressed() }))
      const button = viewNamed(play, "Send")
      expect(button.handlers).toEqual({})
      expect(button.props["accessibilityState"]).toMatchObject({ disabled: true })
    }).pipe(Effect.scoped, onPhone)
  )
})

describe("TextField on iOS", () => {
  it.effect("names the input and sends what's typed", () =>
    Effect.gen(function* () {
      const play = yield* show((h) =>
        TextField(h, { key: "reason", label: "Your reason", value: "", onUpdate: (value) => Sent.Typed({ value }) })
      )
      yield* play.fire(named("Your reason"), "input", { value: "It needs a mark" })
      expect(play.root.model()).toEqual([Sent.Typed({ value: "It needs a mark" })])
    }).pipe(Effect.scoped, onPhone)
  )
})

describe("Node on iOS", () => {
  it.effect("draws each state in its own form and says what it means", () =>
    Effect.gen(function* () {
      const play = yield* show((h) =>
        Scene(h, { label: "Meno" }).children(
          State.literals.map((state) => Node(h, { label: state, signal: { state } }).key(state))
        )
      )
      const node = (state: State) => viewNamed(play, state)
      expect(node("own").props).toMatchObject({ borderStyle: "dashed", accessibilityValue: { text: "your choice" } })
      // Fill is the tutor's attention, so the learner's own mark never has it.
      expect(node("own").props["backgroundColor"]).not.toEqual(hue.own.fill)
      expect(node("attention").props["backgroundColor"]).toEqual(hue.attention.fill)
      expect(node("conflict").children[0]).toMatchObject({ props: { textDecorationLine: "line-through" } })
      expect(Locator.textOf(node("agree"))).toContain("✓")
    }).pipe(Effect.scoped, onPhone)
  )

  it.effect("keeps its signal's outline when it's picked, and adds the ring outside", () =>
    Effect.gen(function* () {
      const play = yield* show((h) =>
        Scene(h, { label: "Meno" }).children(
          Node(h, { label: "mine", signal: { state: "own" } }).key("mine"),
          Node(h, { label: "mine, picked", signal: { state: "own" }, selected: true }).key("picked")
        )
      )
      const plain = viewNamed(play, "mine").props
      const picked = viewNamed(play, "mine, picked").props
      expect(picked).toMatchObject({ borderStyle: "dashed", borderColor: plain["borderColor"] })
      expect(plain["boxShadow"]).toBeUndefined()
      expect(picked["boxShadow"]).toBeDefined()
    }).pipe(Effect.scoped, onPhone)
  )
})

describe("Grid on iOS", () => {
  it.effect("keeps its columns when the last line is short", () =>
    Effect.gen(function* () {
      const play = yield* show((h) =>
        Scene(h, { label: "Premises" }).children(
          Grid(
            h,
            { cols: 3 },
            ["a", "b", "c", "d"].map((name) => Text(h).children(name))
          )
        )
      )
      const grid = viewNamed(play, "Premises").children[0]
      const lines = grid === undefined ? [] : childrenOf(grid)
      expect(lines.map((line) => childrenOf(line).map(Locator.textOf))).toEqual([
        ["a", "b", "c"],
        ["d", "", ""]
      ])
    }).pipe(Effect.scoped, onPhone)
  )
})

describe("CodeLine on iOS", () => {
  it.effect("shows the number it was given, outside the line's own text", () =>
    Effect.gen(function* () {
      const play = yield* show((h) =>
        Code(h, "Counting what is due").children(
          CodeLine(h, { number: 40 }).children(Token(h, "keyword", "const"), " due")
        )
      )
      yield* play.expect(Locator.text("40")).toExist()
      yield* play.expect(Locator.text("const due")).toExist()
    }).pipe(Effect.scoped, onPhone)
  )
})
