import { describe, expect, it } from "@effect/vitest"
import { Effect, type Scope, Schema } from "effect"
import { UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing"
import { Locator, TestHost } from "effect/ui/testing"
import {
  defaultState,
  defaultVariants,
  type Exhibit,
  ExhibitMeta,
  type RenderContext,
  resolveState
} from "../src/core/exhibit.ts"
import type { SurfaceId, ThemeName } from "../src/core/surfaces.ts"
import {
  dragAreaExhibit,
  editableCodeLineExhibit,
  selectableExhibit
} from "../src/exhibits/wave4-interactions.exhibit.ts"
import { SurfaceView, VariantSheet } from "../src/frame/SurfaceView.ts"

const Synced = UiSchema.TaggedEnum({ Synced: { state: Schema.optional(Schema.String) } })
type Synced = typeof Synced.Type

const EXHIBITS = [selectableExhibit, dragAreaExhibit, editableCodeLineExhibit]
const SURFACES: ReadonlyArray<SurfaceId> = ["web-desktop", "web-phone", "ios"]
const THEMES: ReadonlyArray<ThemeName> = ["light", "dark"]
/** Words between two values with a mark for a separator: Decision 14 asks for each in its own place. */
const SEPARATED = /\S\s+(·|•|\||\/|—|–|-)\s+\S/

type Shown = Pick<RenderContext<Synced>, "surface" | "theme" | "state" | "variants">

/** Every state, then every option of every variant, on each surface in each theme. */
const everyCase = (exhibit: Exhibit): ReadonlyArray<Shown> => {
  const base = { state: defaultState(exhibit), variants: defaultVariants(exhibit) }
  return exhibit.surfaces.flatMap((surface) =>
    THEMES.flatMap((theme) => [
      ...exhibit.states.map(({ id }) => ({ ...base, surface, theme, state: id })),
      ...exhibit.variants.flatMap((axis) =>
        axis.options.map(({ value }) => ({
          ...base,
          surface,
          theme,
          state: exhibit.variantState ?? base.state,
          variants: { ...base.variants, [axis.key]: value }
        }))
      )
    ])
  )
}

/** The frame's page with only the exhibit in it, drawn by `draw`. Its model is the last state a press asked for. */
const page = (exhibit: Exhibit, shown: Shown, draw: typeof SurfaceView) =>
  Html.component({ name: "Frame", model: Schema.NullOr(Schema.String), message: Synced }).make({
    init: () => null,
    update: (_, { state }) => state ?? null,
    view: (h) =>
      h.div
        .class("g-frame")
        .attr("data-theme", shown.theme)
        .children(draw(h, exhibit, { ...shown, instance: "test", onSync: ({ state }) => Synced.Synced({ state }) }))
  })

const play = (
  exhibit: Exhibit,
  state: string,
  variants = defaultVariants(exhibit),
  surface: SurfaceId = "web-desktop"
) => HtmlPlay.make(page(exhibit, { surface, theme: "light", state, variants }, SurfaceView), {})

const run = <A, E>(effect: Effect.Effect<A, E, TestHost.TestHost | Scope.Scope>) =>
  effect.pipe(Effect.scoped, Effect.provide(TestHost.layer()))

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
    for (const exhibit of EXHIBITS) expect(exhibit.surfaces, exhibit.id).toEqual(SURFACES)
  })

  it.effect(
    "draw every state and variant on every surface in both themes, with words and no separator",
    () =>
      Effect.forEach(
        EXHIBITS.flatMap((exhibit) => everyCase(exhibit).map((shown) => [exhibit, shown] as const)),
        ([exhibit, shown]) =>
          Effect.gen(function* () {
            for (const draw of [SurfaceView, VariantSheet]) {
              const shownPlay = yield* HtmlPlay.make(page(exhibit, shown, draw), {})
              const text = shownPlay.root.text()
              const where = `${exhibit.id} on ${shown.surface} in ${shown.theme}, ${shown.state}, ${JSON.stringify(shown.variants)}`
              expect(text, where).not.toContain("This exhibit has no")
              expect(text.match(SEPARATED)?.[0], where).toBeUndefined()
              expect(text.trim(), where).not.toBe("")
            }
          }).pipe(Effect.scoped, Effect.provide(TestHost.layer())),
        { discard: true }
      ),
    60_000
  )
})

describe("the Selectable exhibit", () => {
  it.effect("picks nothing at first, then one ring around a stretch, and lets go of it", () =>
    run(
      Effect.gen(function* () {
        const idle = yield* play(selectableExhibit, "default")
        yield* idle.expect(HtmlLocator.role("listbox", { name: "Passage from Meno" })).toExist()
        yield* idle.expect(HtmlLocator.role("option")).toHaveCount(4)
        yield* idle.expect(Locator.attr("aria-selected", "true")).toHaveCount(0)
        yield* idle.click(unit("82c"))
        expect(idle.root.model()).toBe("selected")

        const picked = yield* play(selectableExhibit, "selected")
        yield* picked.expect(Locator.attr("aria-selected", "true")).toHaveCount(3)
        yield* picked.expect(unit("82c")).toHaveAttributes({ "data-first": "", "data-last": false })
        yield* picked.expect(unit("82e")).toHaveAttributes({ "data-first": false, "data-last": "" })
        yield* picked.expect(Locator.text("Selected 82c to 82e")).toExist()

        const one = yield* play(selectableExhibit, "selected", { span: "one" })
        yield* one.expect(unit("82d")).toHaveAttributes({ "aria-selected": "true", "data-first": "", "data-last": "" })
        // Pressing the only unit picked lets go of it.
        yield* one.click(unit("82d"))
        expect(one.root.model()).toBe("default")
      })
    )
  )

  it.effect("keeps a disabled stretch shown, out of the keyboard's way", () =>
    run(
      Effect.gen(function* () {
        const disabled = yield* play(selectableExhibit, "disabled")
        yield* disabled.expect(HtmlLocator.role("listbox")).toHaveAttributes({ "aria-disabled": "true" })
        yield* disabled.expect(Locator.attr("aria-selected", "true")).toHaveCount(3)
        yield* disabled.expect(Locator.attr("tabindex", "0")).toHaveCount(0)
      })
    )
  )

  it.effect("rings the keyboard's place, and keeps each signal's hue on its words", () =>
    run(
      Effect.gen(function* () {
        const focus = yield* play(selectableExhibit, "focus-ring")
        yield* focus.expect(unit("82b")).toHaveAttributes({ tabindex: "0" })
        yield* focus.expect(ringed).toHaveCount(1)
        yield* focus.expect(Locator.inside(unit("82b"), ringed)).toExist()

        const signal = yield* play(selectableExhibit, "signal")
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
    run(
      Effect.gen(function* () {
        const idle = yield* play(dragAreaExhibit, "idle")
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
        expect(idle.root.model()).toBe("dropped")
      })
    )
  )

  it.effect("pins the held look, then the slot's ring, then shows it dropped", () =>
    run(
      Effect.gen(function* () {
        const dragging = yield* play(dragAreaExhibit, "dragging")
        yield* dragging.expect(item("The diagonal")).toHaveAttributes({ "data-held": "", "aria-pressed": "true" })
        yield* dragging.expect(slot).toHaveAttributes({ "data-over": false })

        const over = yield* play(dragAreaExhibit, "over-target")
        yield* over.expect(item("The diagonal")).toHaveAttributes({ "data-held": "" })
        yield* over.expect(slot).toHaveAttributes({ "data-over": "" })

        const dropped = yield* play(dragAreaExhibit, "dropped", { axis: "horizontal" })
        yield* dropped.expect(Locator.inside(slot, item("The diagonal"))).toExist()
        yield* dropped.expect(item("The diagonal")).toHaveAttributes({ "data-held": false, "data-axis": "horizontal" })
        yield* dropped.expect(item("A side of 4")).toHaveAttributes({ "data-axis": "horizontal" })
      })
    )
  )
})

describe("the editable CodeLine exhibit", () => {
  it.effect("draws the fourth line as a field named by its number, with the line's signal", () =>
    run(
      Effect.gen(function* () {
        const guess = yield* play(editableCodeLineExhibit, "guess")
        yield* guess.expect(line4).toHaveValue("const newSide = side * 2")
        yield* guess.expect(Locator.attr("data-editable")).toHaveAttributes({ "data-state": "conflict" })
        yield* guess.expect(Locator.text("const doubled = area * 2")).toExist()
        yield* guess.type(line4, "const newSide = Math.sqrt(")
        expect(guess.root.model()).toBe("typing")

        const typing = yield* play(editableCodeLineExhibit, "typing")
        yield* typing.expect(line4).toHaveValue("const newSide = Math.sqrt(")
        yield* typing.expect(Locator.attr("data-editable")).toHaveAttributes({ "data-state": false })
        yield* typing.keydown(line4, "Enter")
        expect(typing.root.model()).toBe("fixed")

        const fixed = yield* play(editableCodeLineExhibit, "fixed")
        yield* fixed.expect(line4).toHaveValue("const newSide = Math.sqrt(doubled)")
        yield* fixed.expect(Locator.attr("data-editable")).toHaveAttributes({ "data-state": "agree" })
        yield* fixed.expect(Locator.attr("data-dimmed")).toHaveCount(3)
      })
    )
  )
})

describe("the Selectable's iOS view, in the gallery's preview of it", () => {
  it.effect("draws each unit with its reference, and says what's picked", () =>
    run(
      Effect.gen(function* () {
        const idle = yield* play(selectableExhibit, "default", defaultVariants(selectableExhibit), "ios")
        for (const ref of ["82b", "82c", "82d", "82e"])
          yield* idle.expect(Locator.text(ref, { exact: false })).toExist()
        yield* idle.expect(Locator.text("Selected", { exact: false })).toBeAbsent()
        const picked = yield* play(selectableExhibit, "selected", defaultVariants(selectableExhibit), "ios")
        yield* picked.expect(Locator.text("Selected 82c to 82e")).toExist()
        const signal = yield* play(selectableExhibit, "signal", defaultVariants(selectableExhibit), "ios")
        yield* signal.expect(Locator.text("four lines equal")).toExist()
      })
    )
  )
})
