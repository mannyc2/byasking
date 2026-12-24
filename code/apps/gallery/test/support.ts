/** What the tests of one family of exhibits share: finding them, putting one on a page, and what each has to say. */
import { readdirSync } from "node:fs"
import { expect } from "@effect/vitest"
import { Effect, Predicate, type Scope, Schema } from "effect"
import { UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { HtmlPlay } from "effect/ui/html/testing"
import { type Locator, TestHost } from "effect/ui/testing"
import { defaultState, defaultVariants, type Exhibit } from "../src/core/exhibit.ts"
import { SyncChange } from "../src/core/protocol.ts"
import { SurfaceId, ThemeName } from "../src/core/surfaces.ts"
import { SurfaceView } from "../src/frame/SurfaceView.ts"

/** Decision 14: the layout sets two values apart, and not a mark between them. `pnpm lint` finds it in source too. */
export const SEPARATOR = /\S\s+(·|•|\||\/|—|–|-)\s+\S/

export const exhibitsDir = new URL("../src/exhibits/", import.meta.url)

const isExhibit = (value: unknown): value is Exhibit =>
  Predicate.hasProperty(value, "renderWeb") && Predicate.hasProperty(value, "surfaces")

/** The exhibits in the files named this way. One that isn't in the registry yet is still found. */
export const exhibitsIn = async (prefix: string): Promise<ReadonlyArray<Exhibit>> => {
  const files = readdirSync(exhibitsDir).filter((name) => name.startsWith(prefix) && name.endsWith(".exhibit.ts"))
  const modules = await Promise.all(files.map((name): Promise<object> => import(new URL(name, exhibitsDir).href)))
  return modules.flatMap((module) => Object.values(module).filter(isExhibit))
}

/** For `it.each`, which names each test after its exhibit. */
export const byId = (exhibits: ReadonlyArray<Exhibit>) => exhibits.map((exhibit) => [exhibit.id, exhibit] as const)

const Shown = Schema.Struct({
  surface: SurfaceId,
  theme: ThemeName,
  state: Schema.String,
  variants: Schema.Record(Schema.String, Schema.String)
})
export type Shown = typeof Shown.Type

const defaultShown = (exhibit: Exhibit): Shown => ({
  surface: "web-desktop",
  theme: "light",
  state: defaultState(exhibit),
  variants: defaultVariants(exhibit)
})

const shownStates = (exhibit: Exhibit) =>
  new Set([defaultState(exhibit), exhibit.variantState ?? defaultState(exhibit)])

/**
 * Every state, then every option of every variant, on each surface in each theme. The options are seen in the states
 * that show them, or in every one, since some menus and picks only show in a few.
 */
export const casesOf = (exhibit: Exhibit, options: "in every state" | "once" = "once"): ReadonlyArray<Shown> => {
  const base = defaultShown(exhibit)
  const states = exhibit.states.map(({ id }) => id)
  const shown = [
    ...states.map((state) => ({ ...base, state })),
    ...exhibit.variants.flatMap(({ key, options: choices }) =>
      choices.flatMap(({ value }) =>
        (options === "once" ? [...shownStates(exhibit)] : states).map((state) => ({
          ...base,
          state,
          variants: { ...base.variants, [key]: value }
        }))
      )
    )
  ]
  return exhibit.surfaces.flatMap((surface) =>
    ThemeName.literals.flatMap((theme) => shown.map((each) => ({ ...each, surface, theme })))
  )
}

/** Every way to pick one option from each variant. */
export const combinations = ({ variants }: Exhibit) =>
  variants.reduce<ReadonlyArray<Readonly<Record<string, string>>>>(
    (all, { key, options }) => all.flatMap((picked) => options.map(({ value }) => ({ ...picked, [key]: value }))),
    [{}]
  )

/** A frame without the gallery's list. A press moves it to another state or variant, as it does there. */
const frameOf = (exhibit: Exhibit, draw: typeof SurfaceView) =>
  Html.component({
    name: "ExhibitFrame",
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
        .class("g-frame")
        .attr("data-theme", shown.theme)
        .children(draw(h, exhibit, { ...shown, instance: "test", onSync: (change) => ({ _tag: "Synced", change }) }))
  })

/** An exhibit's page. `draw` is `VariantSheet` for all its states and variants at once. */
export const play = (exhibit: Exhibit, shown: Partial<Shown> = {}, draw: typeof SurfaceView = SurfaceView) =>
  HtmlPlay.make(frameOf(exhibit, draw), { ...defaultShown(exhibit), ...shown })

export const alone = <A, E>(effect: Effect.Effect<A, E, TestHost.TestHost | Scope.Scope>) =>
  effect.pipe(Effect.scoped, Effect.provide(TestHost.layer()))

/** Checks that what a page says was drawn, in words that stand on their own. */
export const expectReadable = (text: string, where: string) => {
  expect(text, where).not.toContain("This exhibit has no")
  expect(text.match(SEPARATOR)?.[0], where).toBeUndefined()
}

/** What an exhibit's page says, once it's checked to be readable and to say something besides the phone's clock. */
export const wordsOf = (exhibit: Exhibit, shown: Partial<Shown>, draw: typeof SurfaceView = SurfaceView) =>
  alone(
    Effect.gen(function* () {
      const text = (yield* play(exhibit, shown, draw)).root.text()
      const where = `${exhibit.id}, ${JSON.stringify(shown)}`
      expectReadable(text, where)
      expect(text.replace("9:41", "").trim(), where).not.toBe("")
      return text
    })
  )

/** What someone reads, without the code: a minus sign there is a minus sign. `skip` leaves out more. */
export const proseOf = (node: Locator.Node, skip: (node: Locator.Node) => boolean = () => false): string => {
  if (node.text !== undefined) return node.text
  if (node.tag === "code" || node.tag === "pre" || skip(node)) return ""
  return (node.children ?? []).map((child) => proseOf(child, skip)).join("")
}

/** Checks what an exhibit says about itself: ids of its own for its states, and a default among each variant's options. */
export const expectDeclared = (exhibit: Exhibit) => {
  const states = exhibit.states.map(({ id }) => id)
  expect(states.length).toBeGreaterThan(0)
  expect(new Set(states).size).toBe(states.length)
  for (const { defaultValue, options } of exhibit.variants) {
    expect(options.map(({ value }) => value)).toContain(defaultValue)
  }
}
