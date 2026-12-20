import { readdirSync, readFileSync } from "node:fs"
import { describe, expect, it } from "@effect/vitest"
import { Effect, Schema } from "effect"
import { UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing"
import { TestHost } from "effect/ui/testing"
import { type Exhibit, resolveState, resolveVariants, type VariantValues } from "../src/core/exhibit.ts"
import { SyncChange } from "../src/core/protocol.ts"
import { SurfaceId, ThemeName } from "../src/core/surfaces.ts"
import { CONT_ACCOUNT_EXHIBITS } from "../src/exhibits/cont-account-index.exhibit.ts"
import { SurfaceView, VariantSheet } from "../src/frame/SurfaceView.ts"

/** Decision 14: two values joined by a separator, as `pnpm lint` finds it in source. */
const SEPARATOR = /\S\s+(·|•|\||\/|—|–|-)\s+\S/
const NOT_DRAWN = "This exhibit has no"
const MISSING = "There is no account exhibit"

const Shown = Schema.Struct({
  exhibit: Schema.String,
  surface: SurfaceId,
  theme: ThemeName,
  /** Every state and variant at once, as the gallery's sheet lays them out. */
  sheet: Schema.Boolean,
  state: Schema.String,
  variants: Schema.Record(Schema.String, Schema.String)
})
type Shown = typeof Shown.Type

const Synced = UiSchema.TaggedEnum({ Synced: { change: SyncChange } })

/** One exhibit in one frame, moving between its states as the frame does when something in it is pressed. */
const Frame = Html.component({ name: "ContAccountFrame", props: Shown, model: Shown, message: Synced }).make({
  init: ($) => $.props,
  update: ($, { change }) => ({
    ...$.model,
    ...(change.state === undefined ? {} : { state: change.state }),
    ...(change.variants === undefined ? {} : { variants: change.variants })
  }),
  view: (h, shown) => {
    const exhibit = CONT_ACCOUNT_EXHIBITS.find(({ id }) => id === shown.exhibit)
    const page = h.div.attr("data-theme", shown.theme).attr("data-surface", shown.surface)
    if (exhibit === undefined) return page.children(`${MISSING} called ${shown.exhibit}.`)
    const ctx = {
      instance: "test",
      surface: shown.surface,
      theme: shown.theme,
      state: resolveState(exhibit, shown.state),
      variants: resolveVariants(exhibit, shown.variants),
      onSync: (change: SyncChange) => Synced.Synced({ change })
    }
    return page.children(shown.sheet ? VariantSheet(h, exhibit, ctx) : SurfaceView(h, exhibit, ctx))
  }
})

const open = (shown: Shown) => HtmlPlay.make(Frame, shown)

const defaults = (exhibit: Exhibit): VariantValues => resolveVariants(exhibit, {})

/** Every state with the default variants, then every option of every variant in the first state. */
const cases = (exhibit: Exhibit): ReadonlyArray<{ readonly state: string; readonly variants: VariantValues }> => [
  ...exhibit.states.map(({ id }) => ({ state: id, variants: defaults(exhibit) })),
  ...exhibit.variants.flatMap((axis) =>
    axis.options.map(({ value }) => ({
      state: exhibit.states[0]?.id ?? "",
      variants: { ...defaults(exhibit), [axis.key]: value }
    }))
  )
]

const surfaces = ["web-desktop", "web-phone", "ios"] as const
const themes = ["light", "dark"] as const

const looksDrawn = (text: string, where: string) => {
  expect(text, where).not.toContain(NOT_DRAWN)
  expect(text, where).not.toContain(MISSING)
  expect(text.trim().length, where).toBeGreaterThan(0)
  expect(text.match(SEPARATOR)?.[0], where).toBeUndefined()
}

describe("the account exhibits", () => {
  it("list every one the account files define, each with its own id", () => {
    const dir = new URL("../src/exhibits/", import.meta.url)
    const defined = readdirSync(dir)
      .filter((name) => name.startsWith("cont-account-"))
      .flatMap((name) => readFileSync(new URL(name, dir), "utf8").match(/(?<=id: ")cont-account-[a-z-]+(?=")/g) ?? [])
    const listed = CONT_ACCOUNT_EXHIBITS.map(({ id }) => id)
    expect(listed).toHaveLength(17)
    expect(new Set(listed).size).toBe(listed.length)
    expect([...defined].sort()).toEqual([...listed].sort())
  })

  it.each(CONT_ACCOUNT_EXHIBITS.map((exhibit) => [exhibit.id, exhibit] as const))(
    "%s is drawn for the web and for iOS, among the components or the screens",
    (_, exhibit) => {
      expect(["Components", "Screens"]).toContain(exhibit.group)
      expect(exhibit.surfaces).toEqual(surfaces)
      expect(exhibit.renderNative).toBeDefined()
      expect(exhibit.states.length).toBeGreaterThan(0)
      expect(new Set(exhibit.states.map(({ id }) => id)).size).toBe(exhibit.states.length)
      for (const axis of exhibit.variants) expect(axis.options.map(({ value }) => value)).toContain(axis.defaultValue)
    }
  )

  it.effect.each(CONT_ACCOUNT_EXHIBITS.map((exhibit) => [exhibit.id, exhibit] as const))(
    "%s draws in every state and variant, on every surface, light and dark",
    ([, exhibit]) =>
      Effect.forEach(
        surfaces.flatMap((surface) =>
          themes.flatMap((theme) => cases(exhibit).map((shown) => ({ ...shown, surface, theme })))
        ),
        ({ state, surface, theme, variants }) =>
          Effect.gen(function* () {
            const play = yield* open({ exhibit: exhibit.id, sheet: false, surface, theme, state, variants })
            looksDrawn(play.root.text(), `${surface} ${theme} ${state} ${JSON.stringify(variants)}`)
          }).pipe(Effect.scoped),
        { discard: true }
      ).pipe(Effect.provide(TestHost.layer())),
    60_000
  )

  it.effect.each(
    CONT_ACCOUNT_EXHIBITS.filter(({ coversPage }) => coversPage !== true).map(
      (exhibit) => [exhibit.id, exhibit] as const
    )
  )(
    "%s lays out every state and variant on one sheet, light and dark",
    ([, exhibit]) =>
      Effect.forEach(
        themes,
        (theme) =>
          Effect.gen(function* () {
            const shown = { exhibit: exhibit.id, sheet: true, surface: "web-desktop", theme } as const
            const play = yield* open({ ...shown, state: exhibit.states[0]?.id ?? "", variants: defaults(exhibit) })
            const text = play.root.text()
            looksDrawn(text, theme)
            for (const state of exhibit.states) expect(text).toContain(state.label)
          }).pipe(Effect.scoped),
        { discard: true }
      ).pipe(Effect.provide(TestHost.layer())),
    60_000
  )
})

describe("pressing inside an account exhibit", () => {
  const start = (exhibit: string, surface: SurfaceId, state: string) =>
    open({ exhibit, surface, state, sheet: false, theme: "light", variants: {} })

  it.effect.each(surfaces)("moves the consent page to approving, on %s", (surface) =>
    Effect.gen(function* () {
      const play = yield* start("cont-account-consent", surface, "idle")
      yield* play.click(HtmlLocator.role("button", { name: "Approve" }))
      // A busy button rests, and the iOS frame draws a resting button without its role: its words show the change.
      expect(play.root.text()).toContain("Approving")
    }).pipe(Effect.scoped, Effect.provide(TestHost.layer()))
  )

  it.effect.each(surfaces)("sends a sign-in link from a typed address, on %s", (surface) =>
    Effect.gen(function* () {
      const play = yield* start("cont-account-sign-in", surface, "typing")
      yield* play.click(HtmlLocator.role("button", { name: "Email me a link" }))
      expect(play.root.text()).toContain("Sending link")
    }).pipe(Effect.scoped, Effect.provide(TestHost.layer()))
  )

  it.effect.each(surfaces)("asks for a fresh sign-in before deleting the account, on %s", (surface) =>
    Effect.gen(function* () {
      const play = yield* start("cont-account-delete-account", surface, "stepUp")
      yield* play.click(HtmlLocator.role("button", { name: "Send link" }))
      expect(play.root.text()).toContain("Check your email")
    }).pipe(Effect.scoped, Effect.provide(TestHost.layer()))
  )
})
