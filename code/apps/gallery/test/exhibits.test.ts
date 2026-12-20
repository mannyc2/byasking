import { readdirSync, readFileSync } from "node:fs"
import { describe, expect, it } from "@effect/vitest"
import { Effect, Layer } from "effect"
import { Locator, TestHost } from "effect/ui/testing"
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing"
import { allContrastChecks } from "../src/core/contrast.ts"
import { defaultState, defaultVariants, type Exhibit } from "../src/core/exhibit.ts"
import { encodeFrameHash, type FrameConfig, GalleryBridge } from "../src/core/protocol.ts"
import { LOADERS } from "../src/exhibits/loaders.ts"
import { EXHIBIT_GROUPS, EXHIBITS } from "../src/exhibits/registry.ts"
import { statedGuessExhibit } from "../src/exhibits/stated-guess.exhibit.ts"
import { FramePage } from "../src/frame/FramePage.ts"

const loaded = await Promise.all(Object.values(LOADERS).map((load) => load()))
const each = loaded.map((exhibit) => [exhibit.id, exhibit] as const)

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

const draw = (config: FrameConfig) => HtmlPlay.make(FramePage, { hash: encodeFrameHash(config) })
const alone = Effect.provide(TestLive)

const attrOf = (node: Locator.Node, name: string) => node.attrs?.[name]

/** What someone reads, without code and the terminal's own drawings. */
const prose = (node: Locator.Node): string => {
  if (node.text !== undefined) return node.text
  if (node.tag === "code" || node.tag === "pre" || node.attrs?.["class"]?.split(" ").includes("g-tui") === true)
    return ""
  return (node.children ?? []).map(prose).join("")
}
/** Decision 14: the layout sets things apart, and not a mark between them. */
const joined = /\S\s+(·|•|\||\/|—|–|-)\s+\S/

const read = (path: string) => readFileSync(new URL(`../src/${path}`, import.meta.url), "utf8")
const filesIn = (dir: string) => readdirSync(new URL(`../src/${dir}`, import.meta.url)).map((name) => `${dir}/${name}`)
/** The classes with this prefix that the files name and the stylesheet doesn't. */
const unstyled = (prefix: "g" | "s", dirs: ReadonlyArray<string>, sheet: string) => {
  const css = read(sheet)
  const names = new RegExp(`(?<![\\w-])${prefix}-[a-z0-9]+(?:-[a-z0-9]+)*`, "g")
  const used = new Set(dirs.flatMap(filesIn).flatMap((file) => read(file).match(names) ?? []))
  return [...used].filter((name) => !new RegExp(`\\.${name}(?![\\w-])`).test(css))
}

describe("the gallery's standard", () => {
  it("gives every exhibit its own id, in a group the list shows", () => {
    expect(new Set(EXHIBITS.map(({ id }) => id)).size).toBe(EXHIBITS.length)
    expect(EXHIBITS.filter(({ group }) => !EXHIBIT_GROUPS.includes(group))).toEqual([])
  })

  it.each(each)("%s declares what it draws", (_, exhibit) => {
    const states = exhibit.states.map(({ id }) => id)
    expect(states.length).toBeGreaterThan(0)
    expect(new Set(states).size).toBe(states.length)
    expect(states).toContain(exhibit.variantState ?? defaultState(exhibit))
    for (const axis of exhibit.variants) expect(axis.options.map(({ value }) => value)).toContain(axis.defaultValue)
    expect(exhibit.surfaces.includes("terminal")).toBe(exhibit.renderTerminal !== undefined)
    expect(exhibit.surfaces.includes("ios")).toBe(exhibit.renderNative !== undefined)
  })

  for (const theme of ["light", "dark"] as const) {
    it.effect.each(each)(`%s draws in every state and variant, on every surface it names, in ${theme}`, ([, exhibit]) =>
      Effect.forEach(
        configs(exhibit),
        (config) =>
          Effect.gen(function* () {
            const { root } = yield* draw({ ...config, theme })
            const text = root.text()
            for (const missing of ["There is no exhibit", "This exhibit has no", "Loading this exhibit"]) {
              expect(text).not.toContain(missing)
            }
            expect(attrOf(root.get(Locator.className("g-frame")), "data-theme")).toBe(theme)
            expect(prose(root.container)).not.toMatch(joined)
          }).pipe(Effect.scoped, alone),
        { discard: true }
      )
    )
  }

  const EPHEMERAL_ATTRS = new Set(["id", "for", "aria-labelledby", "aria-describedby", "aria-controls", "name"])

  /** The rendered node tree (tags, semantic attrs, typed props and text), without random kit IDs. */
  const describeTree = (node: Locator.Node): string => {
    if (node.text !== undefined) return JSON.stringify(node.text)
    const attrs = Object.entries(node.attrs ?? {})
      .filter(([k]) => !EPHEMERAL_ATTRS.has(k))
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => `${k}=${v}`)
    const props = Object.entries(node.props ?? {})
      .filter(([k]) => !EPHEMERAL_ATTRS.has(k))
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => `${k}:${String(v)}`)
    const meta = [...attrs, ...props].join(" ")
    return `<${node.tag ?? ""}${meta ? ` ${meta}` : ""}>${(node.children ?? []).map(describeTree).join("")}</>`
  }

  it.effect.each(each.filter(([, { coversPage, variants }]) => coversPage === true && variants.length > 0))(
    "%s looks different in each variant, in the state that shows them",
    ([, exhibit]) =>
      Effect.gen(function* () {
        const base = { ...baseConfig(exhibit), state: exhibit.variantState ?? defaultState(exhibit) }
        const snapshot = (variants: FrameConfig["variants"]) =>
          Effect.map(draw({ ...base, variants }), ({ root }) => describeTree(root.container)).pipe(Effect.scoped, alone)
        for (const { key, options } of exhibit.variants) {
          const shown = yield* Effect.forEach(options, ({ value }) => snapshot({ ...base.variants, [key]: value }))
          expect(new Set(shown).size).toBe(options.length)
        }
      })
  )

  it.effect("starts a component in the state an exhibit picks, on the web and on iOS", () =>
    Effect.gen(function* () {
      const text = (surface: "web-desktop" | "ios", state: string) =>
        Effect.map(draw({ ...baseConfig(statedGuessExhibit), surface, state }), ({ root }) => root.text()).pipe(
          Effect.scoped,
          alone
        )
      for (const surface of ["web-desktop", "ios"] as const) {
        expect(yield* text(surface, "stated")).not.toContain("Undo")
        expect(yield* text(surface, "choosing")).toContain("Cancel")
        expect(yield* text(surface, "changed")).toContain("Undo")
      }
    })
  )

  it.effect("keeps everything about a frame when a link in it is followed", () =>
    Effect.gen(function* () {
      const config: FrameConfig = {
        exhibit: "nav-link",
        surface: "web-phone",
        theme: "dark",
        cvd: "greyscale",
        reducedMotion: true,
        showParts: true,
        matrix: true,
        state: "idle",
        variants: {}
      }
      const { root } = yield* draw(config)
      const links = root.all(HtmlLocator.role("link"))
      expect(links.length).toBeGreaterThan(0)
      for (const link of links) expect(attrOf(link, "href")).toBe(encodeFrameHash(config))
    }).pipe(alone)
  )

  it("has a style for each class the exhibits, the frames and the gallery use", () => {
    expect(unstyled("g", ["exhibits", "frame"], "frame.css")).toEqual([])
    expect(unstyled("s", ["shell"], "gallery.css")).toEqual([])
  })

  it("loads no exhibit's code to list them", () => {
    const shell = ["main.ts", "exhibits/registry.ts", ...filesIn("shell"), ...filesIn("core")]
    expect(shell.filter((file) => /from "[^"]*(loaders|\.exhibit)\.ts"/.test(read(file)))).toEqual([])
  })

  it("keeps every token pair at its contrast, the learner's own marks included", () => {
    const checks = allContrastChecks()
    expect(checks.filter(({ pass }) => !pass)).toEqual([])
    expect(checks.filter(({ label }) => label.startsWith("own ")).length).toBe(10)
  })
})
