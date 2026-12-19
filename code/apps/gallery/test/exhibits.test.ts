import { readdirSync, readFileSync } from "node:fs"
import { describe, expect, it } from "@effect/vitest"
import { Effect, Layer } from "effect"
import { TestHost } from "effect/ui/testing"
import { HtmlPlay } from "effect/ui/html/testing"
import { allContrastChecks } from "../src/core/contrast.ts"
import { defaultState, defaultVariants, type Exhibit } from "../src/core/exhibit.ts"
import { encodeFrameHash, type FrameConfig, GalleryBridge } from "../src/core/protocol.ts"
import { EXHIBIT_GROUPS, EXHIBITS } from "../src/exhibits/registry.ts"
import { statedGuessExhibit } from "../src/exhibits/stated-guess.exhibit.ts"
import { FramePage } from "../src/frame/FramePage.ts"

const TestLive = GalleryBridge.layerTest.pipe(Layer.provideMerge(TestHost.layer()))

const baseConfig = (exhibit: Exhibit): FrameConfig => ({
  exhibit: exhibit.id,
  surface: "web-desktop",
  theme: "light",
  cvd: "none",
  reducedMotion: false,
  showParts: false,
  matrix: false,
  state: defaultState(exhibit),
  variants: defaultVariants(exhibit)
})

const configs = (exhibit: Exhibit): ReadonlyArray<FrameConfig> => {
  const base = baseConfig(exhibit)
  return [
    { ...base, matrix: true },
    ...exhibit.surfaces.flatMap((surface) => [
      ...exhibit.states.map(({ id }) => ({ ...base, surface, state: id })),
      ...exhibit.variants.flatMap((axis) =>
        axis.options.map(({ value }) => ({ ...base, surface, variants: { ...base.variants, [axis.key]: value } }))
      )
    ])
  ]
}

describe("the gallery's standard", () => {
  it("gives every exhibit its own id, in a group the list shows", () => {
    expect(new Set(EXHIBITS.map(({ id }) => id)).size).toBe(EXHIBITS.length)
    expect(EXHIBITS.filter(({ group }) => !EXHIBIT_GROUPS.includes(group))).toEqual([])
  })

  it.each(EXHIBITS.map((exhibit) => [exhibit.id, exhibit] as const))("%s declares what it draws", (_, exhibit) => {
    expect(exhibit.states.length).toBeGreaterThan(0)
    expect(new Set(exhibit.states.map(({ id }) => id)).size).toBe(exhibit.states.length)
    for (const axis of exhibit.variants) expect(axis.options.map(({ value }) => value)).toContain(axis.defaultValue)
    expect(exhibit.surfaces.includes("terminal")).toBe(exhibit.renderTerminal !== undefined)
    const iosViews = [exhibit.renderNative, exhibit.renderIos].filter((render) => render !== undefined)
    expect(iosViews.length).toBe(exhibit.surfaces.includes("ios") ? 1 : 0)
  })

  it.effect.each(EXHIBITS.map((exhibit) => [exhibit.id, exhibit] as const))(
    "%s draws in every state and variant, on every surface it names",
    ([, exhibit]) =>
      Effect.forEach(
        configs(exhibit),
        (config) =>
          Effect.gen(function* () {
            const play = yield* HtmlPlay.make(FramePage, { hash: encodeFrameHash(config) })
            expect(play.root.text()).not.toContain("There is no exhibit")
          }).pipe(Effect.scoped, Effect.provide(TestLive)),
        { discard: true }
      )
  )

  it.effect("starts a component in the state an exhibit picks, on the web and on iOS", () =>
    Effect.gen(function* () {
      const text = (surface: "web-desktop" | "ios", state: string) =>
        Effect.gen(function* () {
          const hash = encodeFrameHash({ ...baseConfig(statedGuessExhibit), surface, state })
          return (yield* HtmlPlay.make(FramePage, { hash })).root.text()
        }).pipe(Effect.scoped, Effect.provide(TestLive))
      for (const surface of ["web-desktop", "ios"] as const) {
        expect(yield* text(surface, "stated")).not.toContain("Undo")
        expect(yield* text(surface, "choosing")).toContain("Cancel")
        expect(yield* text(surface, "changed")).toContain("Undo")
      }
    })
  )

  it("has a style for each class the exhibits and frames use", () => {
    const read = (path: string) => readFileSync(new URL(`../src/${path}`, import.meta.url), "utf8")
    const css = read("frame.css")
    const files = ["exhibits", "frame"].flatMap((dir) =>
      readdirSync(new URL(`../src/${dir}`, import.meta.url)).map((name) => `${dir}/${name}`)
    )
    const used = new Set(files.flatMap((file) => read(file).match(/\bg-[a-z0-9]+(?:-[a-z0-9]+)*/g) ?? []))
    expect([...used].filter((name) => !new RegExp(`\\.${name}(?![\\w-])`).test(css))).toEqual([])
  })

  it("keeps every token pair at its contrast", () => {
    expect(allContrastChecks().filter(({ pass }) => !pass)).toEqual([])
  })
})
