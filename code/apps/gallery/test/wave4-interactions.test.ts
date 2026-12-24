import { describe, expect, it } from "@effect/vitest"
import { Effect, Schema } from "effect"
import { HtmlLocator } from "effect/ui/html/testing"
import { Locator } from "effect/ui/testing"
import { ExhibitMeta, resolveState } from "../src/core/exhibit.ts"
import {
  dragAreaExhibit,
  editableCodeLineExhibit,
  selectableExhibit
} from "../src/exhibits/wave4-interactions.exhibit.ts"
import { SurfaceView, VariantSheet } from "../src/frame/SurfaceView.ts"
import { alone, casesOf, play, wordsOf } from "./support.ts"

const EXHIBITS = [selectableExhibit, dragAreaExhibit, editableCodeLineExhibit]

/** A unit of the passage, by the reference it starts with. */
const unit = (ref: string) =>
  Locator.make(`the unit ${ref}`, (root) =>
    Locator.all(root, HtmlLocator.role("option")).filter((node) => Locator.textOf(node).startsWith(ref))
  )
/** What carries the keyboard's ring, pinned: the ring `:focus-visible` would draw. */
const ringed = Locator.make("the pinned focus ring", (root) =>
  Locator.elements(root).filter((node) =>
    JSON.stringify(node.props?.["style"] ?? node.attrs?.["style"] ?? "").includes("--n-focus")
  )
)
const item = (name: string) => HtmlLocator.role("button", { name })
const slot = HtmlLocator.role("group", { name: "The side of the double square" })
const line4 = HtmlLocator.label("Line 4")

describe("Wave 4's interaction exhibits", () => {
  it("are whole exhibits, on the web and iOS, each with a state the tests below draw", () => {
    const decode = Schema.decodeUnknownSync(ExhibitMeta)
    const ids = EXHIBITS.map(({ id }) => id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const exhibit of EXHIBITS) {
      expect(() => decode(exhibit), exhibit.id).not.toThrow()
      expect(exhibit.surfaces.slice(0, 2), exhibit.id).toEqual(["web-desktop", "web-phone"])
      expect(exhibit.renderNative, exhibit.id).toBeDefined()
      expect(resolveState(exhibit, "nowhere"), exhibit.id).toBe(exhibit.states[0]?.id)
    }
    expect(selectableExhibit.states.map(({ id }) => id)).toEqual([
      "default",
      "selected",
      "disabled",
      "focus-ring",
      "signal"
    ])
    expect(dragAreaExhibit.states.map(({ id }) => id)).toEqual(["idle", "dragging", "over-target", "dropped"])
    // The gallery's browser preview of iOS draws all three, the DragArea's moves by a press on each end.
    for (const exhibit of EXHIBITS) expect(exhibit.surfaces, exhibit.id).toEqual(["web-desktop", "web-phone", "ios"])
  })

  it.effect(
    "draw every state and variant on every surface in both themes, with words and no separator",
    () =>
      Effect.gen(function* () {
        for (const exhibit of EXHIBITS) {
          for (const shown of casesOf(exhibit)) {
            yield* wordsOf(exhibit, shown, SurfaceView)
            yield* wordsOf(exhibit, shown, VariantSheet)
          }
        }
      }),
    60_000
  )
})

describe("the Selectable exhibit", () => {
  it.effect("picks nothing at first, then one ring around a stretch, and lets go of it", () =>
    alone(
      Effect.gen(function* () {
        const idle = yield* play(selectableExhibit, { state: "default" })
        yield* idle.expect(HtmlLocator.role("listbox", { name: "Passage from Meno" })).toExist()
        yield* idle.expect(HtmlLocator.role("option")).toHaveCount(4)
        yield* idle.expect(Locator.attr("aria-selected", "true")).toHaveCount(0)
        yield* idle.click(unit("82c"))
        expect(idle.root.model()).toMatchObject({ state: "selected" })

        const picked = yield* play(selectableExhibit, { state: "selected" })
        yield* picked.expect(Locator.attr("aria-selected", "true")).toHaveCount(3)
        yield* picked.expect(unit("82c")).toHaveAttributes({ "data-first": "", "data-last": false })
        yield* picked.expect(unit("82e")).toHaveAttributes({ "data-first": false, "data-last": "" })
        yield* picked.expect(Locator.text("Selected 82c to 82e")).toExist()

        const one = yield* play(selectableExhibit, { state: "selected", variants: { span: "one" } })
        yield* one.expect(unit("82d")).toHaveAttributes({ "aria-selected": "true", "data-first": "", "data-last": "" })
        // Pressing the only unit picked lets go of it.
        yield* one.click(unit("82d"))
        expect(one.root.model()).toMatchObject({ state: "default" })
      })
    )
  )

  it.effect("keeps a disabled stretch shown, out of the keyboard's way", () =>
    alone(
      Effect.gen(function* () {
        const disabled = yield* play(selectableExhibit, { state: "disabled" })
        yield* disabled.expect(HtmlLocator.role("listbox")).toHaveAttributes({ "aria-disabled": "true" })
        yield* disabled.expect(Locator.attr("aria-selected", "true")).toHaveCount(3)
        yield* disabled.expect(Locator.attr("tabindex", "0")).toHaveCount(0)
      })
    )
  )

  it.effect("rings the keyboard's place, and keeps each signal's hue on its words", () =>
    alone(
      Effect.gen(function* () {
        const focus = yield* play(selectableExhibit, { state: "focus-ring" })
        yield* focus.expect(unit("82b")).toHaveAttributes({ tabindex: "0" })
        yield* focus.expect(ringed).toHaveCount(1)
        yield* focus.expect(Locator.inside(unit("82b"), ringed)).toExist()

        const signal = yield* play(selectableExhibit, { state: "signal" })
        yield* signal.expect(Locator.attr("data-link", "link1")).toHaveText("four lines equal")
        yield* signal.expect(Locator.attr("data-link", "link2")).toHaveText("Four")
        yield* signal.expect(Locator.attr("data-state", "conflict")).toHaveText("double")
        yield* signal.expect(Locator.attr("aria-selected", "true")).toHaveCount(3)
      })
    )
  )
})

describe("the DragArea exhibit", () => {
  it.effect("starts with every side in its place and the slot empty, and tells the page of a move", () =>
    alone(
      Effect.gen(function* () {
        const idle = yield* play(dragAreaExhibit, { state: "idle" })
        yield* idle.expect(item("The diagonal")).toHaveAttributes({
          "aria-roledescription": "draggable",
          "aria-pressed": "false",
          "data-held": false
        })
        yield* idle.expect(slot).toHaveAttributes({ "data-over": false })
        yield* idle.expect(Locator.inside(slot, item("The diagonal"))).toBeAbsent()
        // A press picks it up, and a press on the slot puts it there.
        yield* idle.click(item("The diagonal"))
        yield* idle.expect(item("The diagonal")).toHaveAttributes({ "aria-pressed": "true", "data-held": "" })
        yield* idle.click(slot)
        expect(idle.root.model()).toMatchObject({ state: "dropped" })
      })
    )
  )

  it.effect("pins the held look, then the slot's ring, then shows it dropped", () =>
    alone(
      Effect.gen(function* () {
        const dragging = yield* play(dragAreaExhibit, { state: "dragging" })
        yield* dragging.expect(item("The diagonal")).toHaveAttributes({ "data-held": "", "aria-pressed": "true" })
        yield* dragging.expect(slot).toHaveAttributes({ "data-over": false })

        const over = yield* play(dragAreaExhibit, { state: "over-target" })
        yield* over.expect(item("The diagonal")).toHaveAttributes({ "data-held": "" })
        yield* over.expect(slot).toHaveAttributes({ "data-over": "" })

        const dropped = yield* play(dragAreaExhibit, { state: "dropped", variants: { axis: "horizontal" } })
        yield* dropped.expect(Locator.inside(slot, item("The diagonal"))).toExist()
        yield* dropped.expect(item("The diagonal")).toHaveAttributes({ "data-held": false, "data-axis": "horizontal" })
        yield* dropped.expect(item("A side of 4")).toHaveAttributes({ "data-axis": "horizontal" })
      })
    )
  )
})

describe("the editable CodeLine exhibit", () => {
  it.effect("draws the fourth line as a field named by its number, with the line's signal", () =>
    alone(
      Effect.gen(function* () {
        const guess = yield* play(editableCodeLineExhibit, { state: "guess" })
        yield* guess.expect(line4).toHaveValue("const newSide = side * 2")
        yield* guess.expect(Locator.attr("data-editable")).toHaveAttributes({ "data-state": "conflict" })
        yield* guess.expect(Locator.text("const doubled = area * 2")).toExist()
        yield* guess.type(line4, "const newSide = Math.sqrt(")
        expect(guess.root.model()).toMatchObject({ state: "typing" })

        const typing = yield* play(editableCodeLineExhibit, { state: "typing" })
        yield* typing.expect(line4).toHaveValue("const newSide = Math.sqrt(")
        yield* typing.expect(Locator.attr("data-editable")).toHaveAttributes({ "data-state": false })
        yield* typing.keydown(line4, "Enter")
        expect(typing.root.model()).toMatchObject({ state: "fixed" })

        const fixed = yield* play(editableCodeLineExhibit, { state: "fixed" })
        yield* fixed.expect(line4).toHaveValue("const newSide = Math.sqrt(doubled)")
        yield* fixed.expect(Locator.attr("data-editable")).toHaveAttributes({ "data-state": "agree" })
        yield* fixed.expect(Locator.attr("data-dimmed")).toHaveCount(3)
      })
    )
  )
})

describe("the Selectable's iOS view, in the gallery's preview of it", () => {
  it.effect("draws each unit with its reference, and says what's picked", () =>
    alone(
      Effect.gen(function* () {
        const idle = yield* play(selectableExhibit, { state: "default", surface: "ios" })
        for (const ref of ["82b", "82c", "82d", "82e"])
          yield* idle.expect(Locator.text(ref, { exact: false })).toExist()
        yield* idle.expect(Locator.text("Selected", { exact: false })).toBeAbsent()
        const picked = yield* play(selectableExhibit, { state: "selected", surface: "ios" })
        yield* picked.expect(Locator.text("Selected 82c to 82e")).toExist()
        const signal = yield* play(selectableExhibit, { state: "signal", surface: "ios" })
        yield* signal.expect(Locator.text("four lines equal")).toExist()
      })
    )
  )
})
