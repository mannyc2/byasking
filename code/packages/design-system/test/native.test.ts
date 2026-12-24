import { describe, expect } from "@effect/vitest"
import { Locator, TestHost } from "effect/ui/testing"
import { State } from "../src/options/index.ts"
import { Code, CodeLine, Grid, Menu, Node, Pressable, Scene, Text, TextField, Token } from "../src/native/index.ts"
import { hue } from "../src/native/theme.ts"
import { Sent, itOnPhone, named, onPhone, viewNamed } from "./support/hosts.ts"

const childrenOf = (node: TestHost.TestNode) => (node._tag === "Text" ? [] : node.children)

describe("Pressable on iOS", () => {
  itOnPhone("says its label and sends its message", function* () {
    const play = yield* onPhone((h) => Pressable(h, { label: "Start review", pressed: true, onPress: Sent.Pressed() }))
    yield* play.expect(Locator.text("Start review")).toExist()
    expect(viewNamed(play, "Start review").props).toMatchObject({
      role: "button",
      accessibilityState: { disabled: false, selected: true }
    })
    yield* play.fire(named("Start review"), "press", { x: 0, y: 0 })
    expect(play.root.model()).toEqual([Sent.Pressed()])
  })

  itOnPhone("sends nothing while disabled", function* () {
    const play = yield* onPhone((h) => Pressable(h, { label: "Send", disabled: true, onPress: Sent.Pressed() }))
    const button = viewNamed(play, "Send")
    expect(button.handlers).toEqual({})
    expect(button.props["accessibilityState"]).toMatchObject({ disabled: true })
  })
})

describe("TextField on iOS", () => {
  itOnPhone("names the input and sends what's typed", function* () {
    const play = yield* onPhone((h) =>
      TextField(h, { key: "reason", label: "Your reason", value: "", onUpdate: (value) => Sent.Typed({ value }) })
    )
    yield* play.fire(named("Your reason"), "input", { value: "It needs a mark" })
    expect(play.root.model()).toEqual([Sent.Typed({ value: "It needs a mark" })])
  })
})

describe("Menu on iOS", () => {
  itOnPhone("draws each item's own words, whatever its trigger says", function* () {
    const menu =
      (key: string, trigger?: { readonly label: string }) => (h: Parameters<Parameters<typeof onPhone>[0]>[0]) =>
        Menu(h, {
          key,
          label: "Change this check",
          open: true,
          items: [{ value: "why", label: "Why this grade?" }],
          onToggle: () => Sent.Pressed(),
          onPick: () => Sent.Pressed(),
          ...(trigger !== undefined && { trigger })
        })
    for (const play of [yield* onPhone(menu("icon")), yield* onPhone(menu("named", { label: "Teacher" }))])
      expect(Locator.textOf(viewNamed(play, "Why this grade?"))).toBe("Why this grade?")
  })
})

describe("Node on iOS", () => {
  itOnPhone("draws each state in its own form and says what it means", function* () {
    const play = yield* onPhone((h) =>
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
  })

  itOnPhone("keeps its signal's outline when it's picked, and adds the ring outside", function* () {
    const play = yield* onPhone((h) =>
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
  })
})

describe("Grid on iOS", () => {
  itOnPhone("keeps its columns when the last line is short", function* () {
    const play = yield* onPhone((h) =>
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
  })
})

describe("CodeLine on iOS", () => {
  itOnPhone("shows the number it was given, outside the line's own text", function* () {
    const play = yield* onPhone((h) =>
      Code(h, "Counting what is due").children(
        CodeLine(h, { number: 40 }).children(Token(h, "keyword", "const"), " due")
      )
    )
    yield* play.expect(Locator.text("40")).toExist()
    yield* play.expect(Locator.text("const due")).toExist()
  })
})
