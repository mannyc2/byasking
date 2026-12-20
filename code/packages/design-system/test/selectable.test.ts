import { Native } from "@effect/ui-native"
import { TestDevice } from "@effect/ui-native/testing"
import { describe, expect, it } from "@effect/vitest"
import { Effect, Layer, Schema } from "effect"
import { UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing"
import { Locator, Play, TestHost } from "effect/ui/testing"
import * as native from "../src/native/index.ts"
import { color } from "../src/native/theme.ts"
import {
  extendSpan,
  isSelected,
  orderSpan,
  pressHint,
  pressSpan,
  selectByKey,
  selectedEdges,
  SelectedSpan,
  selectedWords,
  selectStop
} from "../src/options/index.ts"
import * as web from "../src/web/index.ts"

const refs = ["80d", "80e", "81a", "81b"]
const span = (startRef: string, endRef = startRef): SelectedSpan => ({ startRef, endRef })

describe("picking a span", () => {
  it("picks a unit, then up to another, then starts again", () => {
    const one = pressSpan(null, "81a", refs)
    expect(one).toEqual(span("81a"))
    expect(pressSpan(one, "81b", refs)).toEqual(span("81a", "81b"))
    // Pressed backwards, it still runs in the order of the text.
    expect(pressSpan(one, "80d", refs)).toEqual(span("80d", "81a"))
    expect(pressSpan(span("80d", "81a"), "80e", refs)).toEqual(span("80e"))
    expect(pressSpan(one, "81a", refs)).toBeNull()
  })

  it("puts a span in order, and drops one whose ends aren't in the text", () => {
    expect(orderSpan(span("81b", "80d"), refs)).toEqual(span("80d", "81b"))
    expect(orderSpan(span("80d", "99z"), refs)).toBeNull()
    expect(pressSpan(span("99z"), "80d", refs)).toEqual(span("80d"))
  })

  it("has a ring that's open where units meet", () => {
    expect(refs.map((ref) => selectedEdges(span("80e", "81b"), ref, refs))).toEqual([
      undefined,
      { first: true, last: false },
      { first: false, last: false },
      { first: false, last: true }
    ])
    expect(selectedEdges(span("80e"), "80e", refs)).toEqual({ first: true, last: true })
    expect(isSelected(span("81b", "80e"), "81a", refs)).toBe(true)
    expect(isSelected(null, "81a", refs)).toBe(false)
  })

  it("moves one end with Shift, through the other and out of it", () => {
    const grown = extendSpan(span("80e"), "80e", "81a", refs)
    expect(grown).toEqual(span("80e", "81a"))
    expect(extendSpan(grown, "81a", "80e", refs)).toEqual(span("80e"))
    expect(extendSpan(span("80e"), "80e", "80d", refs)).toEqual(span("80d", "80e"))
    // From a unit that's no end of it, a new one starts there.
    expect(extendSpan(span("80d"), "81a", "81b", refs)).toEqual(span("81a", "81b"))
  })

  it("leaves the page the keys that aren't for picking", () => {
    const press = (key: string, shift = false, picked: SelectedSpan | null = null) =>
      selectByKey({ key, shift }, "80e", picked, refs)
    expect(press("ArrowDown")).toEqual({ at: "81a", span: null })
    expect(press("End")).toEqual({ at: "81b", span: null })
    expect(press("Home", true)).toEqual({ at: "80d", span: span("80d", "80e") })
    expect(press(" ")).toEqual({ at: "80e", span: span("80e") })
    expect(press("Escape", false, span("80d"))).toEqual({ at: "80e", span: null })
    // With nothing to let go of, Escape is the page's, and so are Left and Right.
    expect(press("Escape")).toBeUndefined()
    expect(press("ArrowLeft")).toBeUndefined()
    expect(press("a")).toBeUndefined()
  })

  it("says what's picked, and what a press would pick", () => {
    expect(selectedWords(span("81a", "80d"), refs)).toBe("Selected 80d to 81a")
    expect(selectedWords(span("81a"), refs)).toBe("Selected 81a")
    expect(selectedWords(null, refs)).toBe("")
    expect(pressHint(span("80d"), "81a", refs)).toBe("Selects 80d to 81a")
    expect(pressHint(span("80d"), "80d", refs)).toBe("Lets go of it")
  })

  it("keeps the keyboard's place, or the end of the span, or the start", () => {
    expect(selectStop("81b", span("80d"), refs)).toBe("81b")
    expect(selectStop("gone", span("80d", "80e"), refs)).toBe("80e")
    expect(selectStop(null, null, refs)).toBe("80d")
    expect(selectStop(null, null, [])).toBeUndefined()
  })
})

const Picked = UiSchema.TaggedEnum({ Picked: { span: Schema.NullOr(SelectedSpan) } })
const Model = Schema.Struct({ span: Schema.NullOr(SelectedSpan) })

describe("Selectable on the web", () => {
  const reader = (disabled = false) =>
    HtmlPlay.make(
      Html.component({ name: "Reader", model: Model, message: Picked }).make({
        init: () => ({ span: null }),
        update: { Picked: (_, { span }) => ({ span }) },
        view: (h, model) =>
          web.Selectable(
            h,
            {
              key: "meno",
              label: "Passage from Meno",
              refs,
              selected: model.span,
              disabled,
              onSelect: (span) => Picked.Picked({ span })
            },
            (ref) => h.p(`Words of ${ref}`)
          )
      }),
      {}
    )
  const unit = (ref: string) => HtmlLocator.role("option", { name: `Words of ${ref}` })
  const inBrowser = Effect.provide(TestHost.layer())

  it.effect("picks with a press, and up to another with a second", () =>
    Effect.gen(function* () {
      const play = yield* reader()
      yield* play.expect(HtmlLocator.role("listbox", { name: "Passage from Meno" })).toExist()
      yield* play.click(unit("80e"))
      expect(play.root.model()).toEqual({ span: span("80e") })
      yield* play.click(unit("81b"))
      expect(play.root.model()).toEqual({ span: span("80e", "81b") })
      yield* play
        .expect(unit("80e"))
        .toHaveAttributes({ "aria-selected": "true", "data-first": "", "data-last": false })
      yield* play.expect(unit("81a")).toHaveAttributes({ "aria-selected": "true", "data-first": false })
      yield* play.expect(unit("80d")).toHaveAttributes({ "aria-selected": "false" })
      yield* play.expect(Locator.text("Selected 80e to 81b")).toExist()
    }).pipe(Effect.scoped, inBrowser)
  )

  it.effect("picks with the keyboard, from one stop in the page's order", () =>
    Effect.gen(function* () {
      const play = yield* reader()
      yield* play.expect(unit("80d")).toHaveAttributes({ tabindex: "0" })
      yield* play.expect(unit("80e")).toHaveAttributes({ tabindex: "-1" })
      yield* play.focus(unit("80d"))
      yield* play.keydown(unit("80d"), "ArrowDown")
      yield* play.expect(unit("80e")).toBeFocused()
      yield* play.expect(unit("80e")).toHaveAttributes({ tabindex: "0" })
      expect(play.root.model()).toEqual({ span: null })
      yield* play.keydown(unit("80e"), " ")
      yield* play.keydown(unit("80e"), "ArrowDown", { shift: true })
      yield* play.expect(unit("81a")).toBeFocused()
      expect(play.root.model()).toEqual({ span: span("80e", "81a") })
      yield* play.keydown(unit("81a"), "Escape")
      expect(play.root.model()).toEqual({ span: null })
      yield* play.expect(unit("81a")).toBeFocused()
    }).pipe(Effect.scoped, inBrowser)
  )

  it.effect("runs to a unit pressed with Shift", () =>
    Effect.gen(function* () {
      const play = yield* reader()
      yield* play.click(unit("81a"))
      yield* play.fire(unit("80d"), "click", { shift: true })
      expect(play.root.model()).toEqual({ span: span("80d", "81a") })
    }).pipe(Effect.scoped, inBrowser)
  )

  it.effect("is only to read while it's disabled", () =>
    Effect.gen(function* () {
      const play = yield* reader(true)
      yield* play.expect(HtmlLocator.role("listbox")).toHaveAttributes({ "aria-disabled": "true" })
      yield* play.expect(unit("80d")).toHaveAttributes({ tabindex: false })
    }).pipe(Effect.scoped, inBrowser)
  )
})

describe("Selectable on iOS", () => {
  const onPhone = Effect.provide(Layer.merge(TestHost.layer(), TestDevice.layer("ios")))

  it.effect("picks a press at a time, and says what the next would pick", () =>
    Effect.gen(function* () {
      const device = yield* TestDevice.TestDevice
      const play = yield* Play.make(
        Native.component({ name: "Reader", model: Model, message: Picked }).make({
          init: () => ({ span: null }),
          update: { Picked: (_, { span }) => ({ span }) },
          view: (h, model) =>
            native.Selectable(
              h,
              {
                key: "meno",
                label: "Passage from Meno",
                refs,
                selected: model.span,
                onSelect: (span) => Picked.Picked({ span })
              },
              (ref) => h.text.children(`Words of ${ref}`)
            )
        }),
        {}
      )
      const unit = (ref: string) =>
        Locator.make(ref, (root) =>
          Locator.elements(root).filter(
            (node) => node.props?.["role"] === "button" && Locator.textOf(node) === `Words of ${ref}`
          )
        )
      const propsOf = (ref: string) => {
        const node = play.root.get(unit(ref))
        return node._tag === "Text" ? {} : node.props
      }
      yield* play.fire(unit("80e"), "press", { x: 0, y: 0 })
      expect(propsOf("81a")).toMatchObject({ accessibilityHint: "Selects 80e to 81a" })
      yield* play.fire(unit("81a"), "press", { x: 0, y: 0 })
      expect(play.root.model()).toEqual({ span: span("80e", "81a") })
      const picked = { accessibilityState: { selected: true }, borderLeftWidth: 2, borderColor: color.text }
      expect(propsOf("80e")).toMatchObject({ ...picked, borderTopWidth: 2, borderBottomWidth: 0 })
      expect(propsOf("81a")).toMatchObject({ ...picked, borderTopWidth: 0, borderBottomWidth: 2 })
      // A ring, and never a fill.
      expect(propsOf("80e")["backgroundColor"]).toBeUndefined()
      expect(propsOf("80d")).toMatchObject({ accessibilityState: { selected: false }, borderColor: "transparent" })
      expect(device.log().map((entry) => (entry._tag === "Announce" ? entry.announcement : ""))).toContain(
        "Selected 80e to 81a"
      )
    }).pipe(Effect.scoped, onPhone)
  )
})
