import { Native } from "@effect/ui-native"
import { TestDevice } from "@effect/ui-native/testing"
import { describe, expect } from "@effect/vitest"
import { Schema } from "effect"
import { UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing"
import { Sortable } from "effect/ui/kit"
import { Locator, Play } from "effect/ui/testing"
import * as native from "../src/native/index.ts"
import { DragMove, DropPlace, moveItem } from "../src/options/index.ts"
import * as web from "../src/web/index.ts"
import { itOnPhone, itOnWeb, named } from "./support/hosts.ts"

const Moved = UiSchema.TaggedEnum({ Moved: { move: DragMove } })
const Model = Schema.Struct({ places: Schema.Array(DropPlace) })
type Model = typeof Model.Type

const item = (id: string, label: string) => ({ id, label })
const [first, second] = [item("a", "We seek what we know"), item("b", "We seek what we don't")]
const start: Model = {
  places: [
    { id: "premises", label: "Premises", items: [first, second] },
    { id: "slot", label: "Conclusion", items: [], holds: 1 }
  ]
}
const parts = {
  init: () => start,
  update: {
    Moved: ($: { readonly model: Model }, { move }: { readonly move: DragMove }) => ({
      places: moveItem($.model.places, move)
    })
  }
}
const inOrder = (model: Model | undefined) => model?.places.map(({ items }) => items.map(({ id }) => id))

describe("dragging on the web", () => {
  const board = (disabled = false) =>
    HtmlPlay.make(
      Html.component({ name: "Board", model: Model, message: Moved }).make({
        ...parts,
        view: (h, { places }) =>
          web.DragArea(h, { key: "argument", places, disabled, onMove: (move) => Moved.Moved({ move }) }, (dragging) =>
            places.map((place) =>
              web
                .dropTarget(dragging, place.id, web.Stack(h, { gap: 2 }))
                .children(
                  place.items.map(({ id, label }) =>
                    web.draggable(dragging, id, web.Node(h, { label, signal: { link: "link1" } }))
                  )
                )
            )
          )
      }),
      {}
    )
  const node = (label: string) => HtmlLocator.role("button", { name: label })
  const place = (label: string) => HtmlLocator.role("group", { name: label })

  itOnWeb("moves a node to a slot with the keyboard, and the focus goes with it", function* () {
    const play = yield* board()
    yield* play.expect(node(second.label)).toHaveAttributes({
      tabindex: "0",
      "aria-pressed": "false",
      "aria-roledescription": "draggable",
      // What the node's own signal means is still said.
      "aria-description": "first linked idea"
    })
    yield* play.focus(node(second.label))
    yield* play.keydown(node(second.label), " ")
    yield* play.expect(node(second.label)).toHaveAttributes({ "aria-pressed": "true", "data-held": "" })
    yield* play.expect(Locator.text("Picked up We seek what we don't, 2 of 2 in Premises.")).toExist()
    yield* play.keydown(node(second.label), "ArrowDown")
    yield* play.expect(place("Conclusion")).toHaveAttributes({ "data-over": "" })
    yield* play.expect(Locator.text("In Conclusion")).toExist()
    yield* play.keydown(node(second.label), "Enter")
    expect(inOrder(play.root.model())).toEqual([["a"], ["b"]])
    yield* play.expect(node(second.label)).toBeFocused()
    yield* play.expect(Locator.text("We seek what we don't is now in Conclusion.")).toExist()
  })

  itOnWeb("cancels with Escape, and leaves its keys to the page otherwise", function* () {
    const play = yield* board()
    yield* play.focus(node(first.label))
    yield* play.keydown(node(first.label), "Escape")
    yield* play.expectIgnored()
    yield* play.keydown(node(first.label), "ArrowDown")
    yield* play.expectIgnored()
    yield* play.keydown(node(first.label), "Enter")
    yield* play.keydown(node(first.label), "ArrowDown")
    yield* play.expect(node(second.label)).toHaveAttributes({ "data-drop": "after" })
    yield* play.keydown(node(first.label), "Escape")
    expect(inOrder(play.root.model())).toEqual([["a", "b"], []])
    yield* play.expect(Locator.text("We seek what we know is still where it was.")).toExist()
    yield* play.expect(node(second.label)).toHaveAttributes({ "data-drop": false })
  })

  itOnWeb("lets go when the keyboard leaves", function* () {
    const play = yield* board()
    yield* play.focus(node(first.label))
    yield* play.keydown(node(first.label), " ")
    yield* play.fire(node(first.label), "focusout", { within: true })
    yield* play.expectIgnored()
    yield* play.expect(node(first.label)).toHaveAttributes({ "data-held": "" })
    yield* play.fire(node(first.label), "focusout", { within: false })
    yield* play.expect(node(first.label)).toHaveAttributes({ "data-held": false })
  })

  itOnWeb("moves by a press on each end, for a finger or a switch", function* () {
    const play = yield* board()
    yield* play.click(node(first.label))
    yield* play.click(place("Conclusion"))
    expect(inOrder(play.root.model())).toEqual([["b"], ["a"]])
    // The slot is full now, so it doesn't take another.
    yield* play.click(node(second.label))
    yield* play.click(place("Conclusion"))
    expect(inOrder(play.root.model())).toEqual([["b"], ["a"]])
    yield* play.expect(Locator.text("Conclusion is full.")).toExist()
  })

  itOnWeb("follows a pointer, and lands where it lets go", function* () {
    const play = yield* board()
    const from = { list: "premises", index: 0 }
    yield* play.mounted(Sortable.TrackDrag, { _tag: "Started", id: "a", from })
    yield* play.expect(node(first.label)).toHaveAttributes({ "data-held": "" })
    yield* play.mounted(Sortable.TrackDrag, { _tag: "Over", id: "a", to: { list: "slot", index: 0 } })
    yield* play.expect(place("Conclusion")).toHaveAttributes({ "data-over": "" })
    yield* play.mounted(Sortable.TrackDrag, { _tag: "Out", id: "a" })
    yield* play.expect(place("Conclusion")).toHaveAttributes({ "data-over": false })
    yield* play.mounted(Sortable.TrackDrag, { _tag: "Over", id: "a", to: { list: "premises", index: 1 } })
    yield* play.expect(node(second.label)).toHaveAttributes({ "data-drop": "after" })
    yield* play.mounted(Sortable.TrackDrag, {
      _tag: "Dropped",
      id: "a",
      from,
      to: { list: "premises", index: 1 }
    })
    expect(inOrder(play.root.model())).toEqual([["b", "a"], []])
  })

  itOnWeb("can't be moved while it's disabled", function* () {
    const play = yield* board(true)
    yield* play.expect(node(first.label)).toBeAbsent()
    yield* play.expect(place("Premises")).toExist()
    yield* play.expectMount(Sortable.TrackDrag({ disabled: true, orientation: "vertical" }))
  })
})

describe("dragging on iOS", () => {
  const board = Play.make(
    Native.component({ name: "Board", model: Model, message: Moved }).make({
      ...parts,
      view: (h, { places }) =>
        native.DragArea(h, { key: "argument", places, onMove: (move) => Moved.Moved({ move }) }, (dragging) =>
          places.map((place) =>
            native
              .dropTarget(dragging, place.id, native.Stack(h, { gap: 2 }))
              .children(place.items.map(({ id, label }) => native.draggable(dragging, id, native.Node(h, { label }))))
          )
        )
    }),
    {}
  )
  const here = { x: 0, y: 0 }

  itOnPhone("moves by a press on each end", function* () {
    const device = yield* TestDevice.TestDevice
    const play = yield* board
    yield* play.fire(named(second.label), "press", here)
    yield* play.fire(named("Put it in Conclusion"), "press", here)
    expect(inOrder(play.root.model())).toEqual([["a"], ["b"]])
    const said = device.log().map((entry) => (entry._tag === "Announce" ? entry.announcement : ""))
    expect(said).toContain("We seek what we don't is now in Conclusion.")
  })

  itOnPhone("moves with VoiceOver's own actions, in one go", function* () {
    const play = yield* board
    yield* play.fire(named(first.label), "accessibilityAction", { actionName: "on" })
    expect(inOrder(play.root.model())).toEqual([["b", "a"], []])
    yield* play.fire(named(first.label), "accessibilityAction", { actionName: "back" })
    expect(inOrder(play.root.model())).toEqual([["a", "b"], []])
  })

  itOnPhone("follows a finger that has held it, and leaves the rest to the scroll", function* () {
    const device = yield* TestDevice.TestDevice
    const play = yield* board
    const boxes = new Map([
      [named(first.label), { x: 0, y: 0, width: 300, height: 40 }],
      [named(second.label), { x: 0, y: 50, width: 300, height: 40 }],
      [named("Premises"), { x: 0, y: 0, width: 300, height: 100 }],
      [named("Conclusion"), { x: 0, y: 200, width: 300, height: 60 }]
    ])
    device.setMeasure((node) => [...boxes].find(([at]) => play.root.all(at).includes(node))?.[1])
    const at = (moveX: number, moveY: number) => ({
      x0: 10,
      y0: 10,
      moveX,
      moveY,
      dx: moveX - 10,
      dy: moveY - 10,
      vx: 0,
      vy: 0,
      numberActiveTouches: 1
    })
    yield* play.fire(named(first.label), "panStart", at(10, 13))
    yield* play.expectIgnored()
    yield* play.fire(named(first.label), "longPress", here)
    yield* play.fire(named(first.label), "panStart", at(10, 13))
    yield* play.fire(named(first.label), "pan", at(12, 220))
    const held = play.root.get(named(first.label))
    expect(held._tag === "Text" ? {} : held.props).toMatchObject({
      transform: [{ translateX: 2 }, { translateY: 210 }],
      zIndex: 1
    })
    yield* play.fire(named(first.label), "panEnd", at(12, 220))
    expect(inOrder(play.root.model())).toEqual([["b"], ["a"]])
  })
})
