import { describe, expect, it } from "@effect/vitest"
import { Effect, Schema } from "effect"
import { UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { HtmlPlay } from "effect/ui/html/testing"
import { TestHost } from "effect/ui/testing"
import { defaultState, defaultVariants, type Exhibit, type RenderContext } from "../src/core/exhibit.ts"
import type { SurfaceId, ThemeName } from "../src/core/surfaces.ts"
import { DASHBOARD_EXHIBITS } from "../src/exhibits/cont-dashboard-all.exhibit.ts"
import { EXHIBIT_GROUPS, EXHIBITS } from "../src/exhibits/registry.ts"
import { SurfaceView, VariantSheet } from "../src/frame/SurfaceView.ts"

const Synced = UiSchema.TaggedEnum({ Synced: {} })
type Synced = typeof Synced.Type

const SURFACES: ReadonlyArray<SurfaceId> = ["web-desktop", "web-phone", "ios"]
const THEMES: ReadonlyArray<ThemeName> = ["light", "dark"]
/** Words between two values with a mark for a separator: Decision 14 asks for each in its own place. */
const SEPARATED = /\S\s+(·|•|\||\/|—|–|-)\s+\S/

type Shown = Pick<RenderContext<Synced>, "surface" | "theme" | "state" | "variants">

/** Every state, then every option of every variant, on each surface in each theme. */
const everyCase = (exhibit: Exhibit): ReadonlyArray<Shown> => {
  const base = { state: defaultState(exhibit), variants: defaultVariants(exhibit) }
  return SURFACES.flatMap((surface) =>
    THEMES.flatMap((theme) => [
      ...exhibit.states.map(({ id }) => ({ ...base, surface, theme, state: id })),
      ...exhibit.variants.flatMap((axis) =>
        axis.options.map(({ value }) => ({
          ...base,
          surface,
          theme,
          variants: { ...base.variants, [axis.key]: value }
        }))
      )
    ])
  )
}

/** The frame's page with only the exhibit in it, drawn by `draw`. */
const page = (exhibit: Exhibit, shown: Shown, draw: typeof SurfaceView) =>
  Html.component({ name: "Frame", model: Schema.Null, message: Synced }).make({
    init: () => null,
    update: ($) => $.model,
    view: (h) =>
      h.div
        .class("g-frame")
        .attr("data-theme", shown.theme)
        .children(draw(h, exhibit, { ...shown, instance: "test", onSync: () => Synced.Synced() }))
  })

const textOf = (exhibit: Exhibit, shown: Shown, draw: typeof SurfaceView) =>
  Effect.gen(function* () {
    const play = yield* HtmlPlay.make(page(exhibit, shown, draw), {})
    return play.root.text()
  }).pipe(Effect.scoped, Effect.provide(TestHost.layer()))

describe("the dashboard's exhibits", () => {
  it("each have their own id, apart from the gallery's, in a group the list shows", () => {
    const ids = DASHBOARD_EXHIBITS.map(({ id }) => id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids.filter((id) => EXHIBITS.some((exhibit) => exhibit.id === id))).toEqual([])
    expect(DASHBOARD_EXHIBITS.filter(({ group }) => !EXHIBIT_GROUPS.includes(group))).toEqual([])
    expect(ids).toHaveLength(14)
  })

  it.each(DASHBOARD_EXHIBITS.map((exhibit) => [exhibit.id, exhibit] as const))(
    "%s declares what it draws",
    (_, exhibit) => {
      expect(exhibit.states.length).toBeGreaterThan(0)
      expect(new Set(exhibit.states.map(({ id }) => id)).size).toBe(exhibit.states.length)
      for (const axis of exhibit.variants) expect(axis.options.map(({ value }) => value)).toContain(axis.defaultValue)
      expect(exhibit.surfaces).toEqual(SURFACES)
      expect(exhibit.renderNative).toBeDefined()
    }
  )

  it.effect.each(DASHBOARD_EXHIBITS.map((exhibit) => [exhibit.id, exhibit] as const))(
    "%s draws every state and variant, on the web, a phone and iOS, light and dark",
    ([, exhibit]) =>
      Effect.forEach(
        everyCase(exhibit),
        (shown) =>
          Effect.gen(function* () {
            for (const draw of [SurfaceView, VariantSheet]) {
              const text = yield* textOf(exhibit, shown, draw)
              const where = `${exhibit.id} on ${shown.surface} in ${shown.theme}, ${shown.state}, ${JSON.stringify(shown.variants)}`
              expect(text, where).not.toContain("This exhibit has no")
              expect(text.match(SEPARATED)?.[0], where).toBeUndefined()
              expect(text.trim(), where).not.toBe("")
            }
          }),
        { discard: true }
      )
  )
})
