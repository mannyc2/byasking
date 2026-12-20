import { describe, expect, it } from "@effect/vitest"
import { Effect, Schema } from "effect"
import { UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { HtmlPlay } from "effect/ui/html/testing"
import { Locator, TestHost } from "effect/ui/testing"
import { defaultState, defaultVariants, type Exhibit, type RenderContext } from "../src/core/exhibit.ts"
import { contSessionExhibits } from "../src/exhibits/cont-session-index.exhibit.ts"
import { EXHIBIT_GROUPS, EXHIBITS } from "../src/exhibits/registry.ts"
import { SurfaceView, VariantSheet } from "../src/frame/SurfaceView.ts"

const Synced = UiSchema.TaggedEnum({ Synced: {} })

type Shown = Omit<RenderContext<never>, "onSync" | "instance">

/** One exhibit as a frame draws it, or all of its sheet. */
const draw = (exhibit: Exhibit, shown: Shown, sheet = false) =>
  HtmlPlay.make(
    Html.component({ name: "Drawing", model: Schema.Null, message: Synced }).make({
      init: () => null,
      update: ($) => $.model,
      view: (h) => {
        const ctx = { ...shown, instance: "frame", onSync: () => Synced.Synced() }
        return h.div
          .attr("data-theme", shown.theme)
          .children(sheet ? VariantSheet(h, exhibit, ctx) : SurfaceView(h, exhibit, ctx))
      }
    }),
    {}
  )

const cases = (exhibit: Exhibit): ReadonlyArray<Shown> => {
  const variants = defaultVariants(exhibit)
  const state = defaultState(exhibit)
  return (["light", "dark"] as const).flatMap((theme) =>
    exhibit.surfaces.flatMap((surface) => [
      // Every option in every state, since a menu or a pick only shows in some of them.
      ...exhibit.states.map(({ id }) => ({ theme, surface, state: id, variants })),
      ...exhibit.variants.flatMap((axis) =>
        axis.options.flatMap(({ value }) =>
          exhibit.states.map(({ id }) => ({ theme, surface, state: id, variants: { ...variants, [axis.key]: value } }))
        )
      ),
      { theme, surface, state, variants }
    ])
  )
}

/** Decision 14: two values never share a line with a mark between them. */
const SEPARATOR = /\S\s+(·|•|\||\/|—|–|-)\s+\S/

const named = contSessionExhibits.map((exhibit) => [exhibit.id, exhibit] as const)

describe("the session's exhibits", () => {
  it("have ids of their own, in groups the gallery lists", () => {
    const ids = contSessionExhibits.map(({ id }) => id)
    // The gallery may list these too, so only another exhibit under the same id is a clash.
    const clashes = EXHIBITS.filter(({ id, title }) =>
      contSessionExhibits.some((own) => own.id === id && own.title !== title)
    )
    expect(contSessionExhibits).toHaveLength(18)
    expect(new Set(ids).size).toBe(ids.length)
    expect(clashes).toEqual([])
    expect(contSessionExhibits.filter(({ group }) => !EXHIBIT_GROUPS.includes(group))).toEqual([])
  })

  it.each(named)("%s declares what it draws", (_, exhibit) => {
    expect(new Set(exhibit.states.map(({ id }) => id)).size).toBe(exhibit.states.length)
    for (const axis of exhibit.variants) expect(axis.options.map(({ value }) => value)).toContain(axis.defaultValue)
    expect([...exhibit.surfaces].sort()).toEqual(["ios", "mcp-inline", "web-desktop", "web-phone"])
    expect(exhibit.renderNative).toBeDefined()
  })

  it.effect.each(named)(
    "%s draws in every state and variant, on every surface, in light and dark",
    ([, exhibit]) =>
      Effect.forEach(
        cases(exhibit),
        (shown) =>
          Effect.gen(function* () {
            const play = yield* draw(exhibit, shown)
            const where = `${shown.surface}, ${shown.state}, ${JSON.stringify(shown.variants)}`
            expect(play.root.text(), where).not.toMatch(/This exhibit has no .* version yet/)
            expect(play.root.text(), where).not.toMatch(SEPARATOR)
            yield* play.expect(Locator.tag("iframe")).toBeAbsent()
          }).pipe(Effect.scoped, Effect.provide(TestHost.layer())),
        { discard: true }
      ),
    60_000
  )

  it.effect.each(named)("%s lays out its sheet in light and dark", ([, exhibit]) =>
    Effect.forEach(
      ["light", "dark"] as const,
      (theme) =>
        Effect.gen(function* () {
          const shown = {
            theme,
            surface: "web-desktop",
            state: defaultState(exhibit),
            variants: defaultVariants(exhibit)
          } as const
          const play = yield* draw(exhibit, shown, true)
          for (const { label } of exhibit.states) expect(play.root.text()).toContain(label)
          expect(play.root.text()).not.toMatch(SEPARATOR)
        }).pipe(Effect.scoped, Effect.provide(TestHost.layer())),
      { discard: true }
    )
  )
})
