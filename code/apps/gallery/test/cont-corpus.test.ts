import { readdirSync } from "node:fs"
import { describe, expect, it } from "@effect/vitest"
import { Effect, Predicate, Schema } from "effect"
import { UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing"
import { Locator, TestHost } from "effect/ui/testing"
import { defaultState, defaultVariants, type Exhibit } from "../src/core/exhibit.ts"
import { SyncChange } from "../src/core/protocol.ts"
import { SurfaceId, ThemeName } from "../src/core/surfaces.ts"
import { SurfaceView, VariantSheet } from "../src/frame/SurfaceView.ts"

const dir = new URL("../src/exhibits/", import.meta.url)
const isExhibit = (value: unknown): value is Exhibit =>
  Predicate.hasProperty(value, "renderWeb") && Predicate.hasProperty(value, "surfaces")

/** Found by file name, so one that isn't in the registry yet is still drawn here. */
const files = readdirSync(dir).filter((name) => name.startsWith("cont-corpus-"))
const modules = await Promise.all(files.map((name): Promise<object> => import(new URL(name, dir).href)))
const exhibits = modules.flatMap((module) => Object.values(module).filter(isExhibit))
const exhibitOf = (id: string): Exhibit => {
  const found = exhibits.find((exhibit) => exhibit.id === id)
  if (found === undefined) throw new Error(`No exhibit is called ${id}`)
  return found
}

const Shown = Schema.Struct({
  surface: SurfaceId,
  theme: ThemeName,
  state: Schema.String,
  variants: Schema.Record(Schema.String, Schema.String)
})
type Shown = typeof Shown.Type

/** A frame of the gallery without its list of exhibits. A press moves it on, as it does there. */
const frameOf = (exhibit: Exhibit, draw: typeof SurfaceView) =>
  Html.component({
    name: "CorpusFrame",
    props: Shown,
    model: Shown,
    message: UiSchema.TaggedEnum({ Synced: { change: SyncChange } })
  }).make({
    init: ($) => $.props,
    update: ($, { change }) => ({
      ...$.model,
      state: change.state ?? $.model.state,
      variants: change.variants ?? $.model.variants
    }),
    view: (h, shown) =>
      h.div
        .attr("data-theme", shown.theme)
        .children(draw(h, exhibit, { ...shown, instance: "test", onSync: (change) => ({ _tag: "Synced", change }) }))
  })

const play = (exhibit: Exhibit, shown: Partial<Shown> = {}, draw: typeof SurfaceView = SurfaceView) =>
  HtmlPlay.make(frameOf(exhibit, draw), {
    surface: "web-desktop",
    theme: "light",
    state: defaultState(exhibit),
    variants: defaultVariants(exhibit),
    ...shown
  })

const SEPARATOR = /\S\s+(·|•|\||\/|—|–|-)\s+\S/

/** Each state with each option of each variant, so a layout is seen in every state and not only the first. */
const cases = (exhibit: Exhibit): ReadonlyArray<Pick<Shown, "state" | "variants">> => {
  const base = defaultVariants(exhibit)
  const variants = [
    base,
    ...exhibit.variants.flatMap(({ defaultValue, key, options }) =>
      options.filter(({ value }) => value !== defaultValue).map(({ value }) => ({ ...base, [key]: value }))
    )
  ]
  return exhibit.states.flatMap(({ id }) => variants.map((chosen) => ({ state: id, variants: chosen })))
}

describe("the course, source and reader exhibits", () => {
  it("are one for each component, with ids of their own", () => {
    expect(exhibits.map(({ id }) => id).sort()).toEqual([
      "add-source",
      "course-browser",
      "course-card",
      "passage",
      "passage-note",
      "reader",
      "report-course",
      "saved-beats",
      "share-course",
      "source-list",
      "sources-sheet",
      "start-course",
      "version-notice"
    ])
    for (const { group, states, surfaces, variants } of exhibits) {
      expect(["Components", "Screens"]).toContain(group)
      expect(surfaces).toEqual(["web-desktop", "web-phone", "ios"])
      expect(new Set(states.map(({ id }) => id)).size).toBe(states.length)
      for (const { defaultValue, options } of variants)
        expect(options.map(({ value }) => value)).toContain(defaultValue)
    }
  })

  it.effect.each(exhibits.map((exhibit) => [exhibit.id, exhibit] as const))(
    "%s draws everywhere, in words that stand on their own",
    ([, exhibit]) =>
      Effect.gen(function* () {
        const check = (shown: Partial<Shown>, draw: typeof SurfaceView) =>
          Effect.gen(function* () {
            const text = (yield* play(exhibit, shown, draw)).root.text()
            expect(text).not.toMatch(/This exhibit has no .* version yet/)
            expect(text).not.toMatch(SEPARATOR)
            expect(text).not.toMatch(/undefined|null|NaN|\[object/)
            expect(text.replace("9:41", "").trim()).not.toBe("")
          }).pipe(Effect.scoped, Effect.provide(TestHost.layer()))
        for (const theme of ["light", "dark"] as const) {
          yield* check({ theme }, VariantSheet)
          for (const surface of ["web-desktop", "web-phone", "ios"] as const) {
            for (const shown of cases(exhibit)) yield* check({ ...shown, surface, theme }, SurfaceView)
          }
        }
      })
  )

  it.effect.each(["web-desktop", "ios"] as const)("selects a run of units with two presses, on %s", (surface) =>
    Effect.gen(function* () {
      const passage = yield* play(exhibitOf("passage"), { surface, state: "selecting" })
      const unit = (ref: string) => HtmlLocator.role("button", { name: new RegExp(`^Select ${ref}`) })
      const picked = { "aria-pressed": "true" }
      yield* passage.click(unit("82d"))
      yield* passage.click(unit("82b"))
      for (const ref of ["82b", "82c", "82d"]) yield* passage.expect(unit(ref)).toHaveAttributes(picked)
      yield* passage.expect(unit("82e")).toHaveAttributes({ "aria-pressed": "false" })
      yield* passage.click(HtmlLocator.role("button", { name: "Clear" }))
      yield* passage.expect(unit("82b")).toHaveAttributes({ "aria-pressed": "false" })
    }).pipe(Effect.scoped, Effect.provide(TestHost.layer()))
  )

  it.effect.each(["web-desktop", "ios"] as const)("asks before it publishes, on %s", (surface) =>
    Effect.gen(function* () {
      const share = yield* play(exhibitOf("share-course"), { surface, state: "link" })
      const dialog = HtmlLocator.role("dialog")
      yield* share.click(HtmlLocator.role("radio", { name: /^Public/ }))
      yield* share.expect(dialog).toBeAbsent()
      yield* share.click(HtmlLocator.role("button", { name: "Publish" }))
      yield* share.expect(dialog).toExist()
      yield* share.click(Locator.inside(dialog, HtmlLocator.role("button", { name: "Publish" })))
      expect(share.root.text()).toContain("Sending it in.")
    }).pipe(Effect.scoped, Effect.provide(TestHost.layer()))
  )
})
