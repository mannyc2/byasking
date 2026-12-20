import { readFileSync } from "node:fs"
import { describe, expect, it } from "@effect/vitest"
import { Effect, Layer, Schema } from "effect"
import { TestClock } from "effect/testing"
import { HtmlLocator, HtmlPlay, TestMediaQueries } from "effect/ui/html/testing"
import { Locator, TestHost } from "effect/ui/testing"
import { defaultState, defaultVariants, type Exhibit, ExhibitMeta } from "../src/core/exhibit.ts"
import { EXHIBIT_GROUPS, EXHIBITS } from "../src/exhibits/registry.ts"
import { codeMorphExhibit, narrationBarExhibit } from "../src/exhibits/wave4-morph-narration.exhibit.ts"
import { ExhibitPage } from "../src/frame/ExhibitPage.ts"

/** Decision 14: two values never share a line with a mark between them. */
const SEPARATOR = /\S\s+(·|•|\||\/|—|–|-)\s+\S/
/** What someone reads, without the code: a minus sign there is a minus sign. */
const prose = (node: Locator.Node): string => {
  if (node.text !== undefined) return node.text
  if (node.tag === "code" || node.tag === "pre") return ""
  return (node.children ?? []).map(prose).join("")
}

const TestLive = Layer.merge(TestHost.layer(), TestMediaQueries.layer)

type PageProps = Parameters<ReturnType<typeof ExhibitPage>>[1]["props"]
/** An exhibit's page by itself. The gallery's list is where a frame would find it, and that's put together elsewhere. */
const draw = (exhibit: Exhibit, shown: Partial<PageProps> = {}) =>
  HtmlPlay.make(ExhibitPage(exhibit), {
    surface: "web-desktop",
    theme: "light",
    matrix: false,
    here: "#",
    state: defaultState(exhibit),
    ...shown,
    variants: { ...defaultVariants(exhibit), ...shown.variants }
  })

/** Every way to pick one option from each variant. */
const combinations = ({ variants }: Exhibit) =>
  variants.reduce<ReadonlyArray<Readonly<Record<string, string>>>>(
    (all, { key, options }) => all.flatMap((picked) => options.map(({ value }) => ({ ...picked, [key]: value }))),
    [{}]
  )
const named = (name: string) => HtmlLocator.role("button", { name })
const said = (state: string) => Locator.className("p-word").pipe(Locator.and(Locator.attr("data-state", state)))

describe.each([
  [codeMorphExhibit.id, codeMorphExhibit],
  [narrationBarExhibit.id, narrationBarExhibit]
] as const)("%s", (id, exhibit) => {
  it("says what it is the way every exhibit does, and takes no other's id", () => {
    expect(Schema.is(ExhibitMeta)(exhibit)).toBe(true)
    expect(EXHIBIT_GROUPS).toContain(exhibit.group)
    expect(EXHIBITS.filter((other) => other.id === id).length).toBeLessThanOrEqual(1)
    expect(exhibit.surfaces).toEqual(["web-desktop", "web-phone", "ios"])
    for (const { defaultValue, options } of exhibit.variants) {
      expect(options.map(({ value }) => value)).toContain(defaultValue)
    }
    const words = [
      exhibit.title,
      exhibit.summary,
      ...exhibit.states.flatMap(({ description, label }) => [label, description]),
      ...exhibit.variants.flatMap(({ label, options }) => [label, ...options.map((option) => option.label)])
    ]
    for (const each of words) expect(each).not.toMatch(SEPARATOR)
  })

  it.effect.each(
    exhibit.surfaces.flatMap((surface) => (["light", "dark"] as const).map((theme) => [surface, theme] as const))
  )("draws every variant in every state on %s in %s", ([surface, theme]) =>
    Effect.forEach(
      exhibit.states.flatMap((state) => combinations(exhibit).map((variants) => ({ state: state.id, variants }))),
      (shown) =>
        Effect.gen(function* () {
          const { root } = yield* draw(exhibit, { ...shown, surface, theme })
          const where = JSON.stringify(shown)
          expect(root.text(), where).not.toContain("This exhibit has no")
          expect(prose(root.container), where).not.toMatch(SEPARATOR)
          expect(root.text().length, where).toBeGreaterThan(40)
        }).pipe(Effect.scoped, Effect.provide(TestLive)),
      { discard: true }
    )
  )

  it.effect("lays every state and option out on one sheet", () =>
    Effect.gen(function* () {
      const play = yield* draw(exhibit, { matrix: true })
      const options = exhibit.variants.reduce((count, axis) => count + axis.options.length - 1, 0)
      yield* play.expect(Locator.className("g-case")).toHaveCount(exhibit.states.length + options)
    }).pipe(Effect.scoped, Effect.provide(TestLive))
  )

  it("names no class the gallery doesn't style", () => {
    const file = readFileSync(new URL("../src/exhibits/wave4-morph-narration.exhibit.ts", import.meta.url), "utf8")
    expect(file).not.toMatch(/(?<![\w-])g-[a-z]/)
  })
})

describe("code-morph", () => {
  it.effect("shows what each state says it does", () =>
    Effect.gen(function* () {
      const marks = Locator.className("u-morph-mark")
      const result = Locator.className("u-morph-result")
      const open = yield* draw(codeMorphExhibit)
      yield* open.expect(marks).toBeAbsent()
      const changed = yield* draw(codeMorphExhibit, { state: "changed" })
      yield* changed.expect(marks).toExist()
      const unmarked = yield* draw(codeMorphExhibit, { state: "changed", variants: { marks: "off" } })
      yield* unmarked.expect(marks).toBeAbsent()
      const picked = yield* draw(codeMorphExhibit, { state: "picked" })
      yield* picked
        .expect(Locator.className("u-morph-pick").pipe(Locator.and(Locator.attr("aria-pressed", "true"))))
        .toHaveCount(1)
      for (const { value: lesson } of codeMorphExhibit.variants[0]?.options ?? []) {
        const wrong = yield* draw(codeMorphExhibit, { state: "wrong", variants: { lesson } })
        yield* wrong.expect(result).toHaveText(/^Not quite\. ./)
        const right = yield* draw(codeMorphExhibit, { state: "right", variants: { lesson } })
        yield* right.expect(result).toHaveText("That's right.")
      }
      const still = yield* draw(codeMorphExhibit, { state: "still" })
      yield* still.expect(marks).toExist()
      yield* still.expect(Locator.className("u-morph-left")).toBeAbsent()
    }).pipe(Effect.scoped, Effect.provide(TestLive))
  )

  it.effect.each(codeMorphExhibit.surfaces)("can be stepped on %s", (surface) =>
    Effect.gen(function* () {
      const play = yield* draw(codeMorphExhibit, { surface })
      const before = play.root.text()
      yield* play.click(named("Next step"))
      expect(play.root.text()).toContain("With a memory")
      yield* play.click(named("Previous step"))
      expect(play.root.text()).toContain("As it's defined")
      expect(before).toContain("As it's defined")
    }).pipe(Effect.scoped, Effect.provide(TestLive))
  )
})

describe("narration-bar", () => {
  it.effect.each(narrationBarExhibit.surfaces)("plays from where the state puts it, on %s", (surface) =>
    Effect.gen(function* () {
      const play = yield* draw(narrationBarExhibit, { surface, state: "playing" })
      const onStep = () => play.root.text().includes("With a memory")
      expect(onStep()).toBe(true)
      yield* play.expect(named("Pause")).toExist()
      // The lesson runs to its end by itself, and takes the code with it.
      yield* Effect.andThen(TestClock.adjust(FRAME), TestHost.settle).pipe(Effect.repeat({ times: 1200 }))
      expect(play.root.text()).toContain("Constant space")
      yield* play.expect(named("Play again")).toExist()
    }).pipe(Effect.scoped, Effect.provide(TestLive))
  )

  it.effect("holds still in the states that don't play", () =>
    Effect.gen(function* () {
      const current = (state: string) =>
        Effect.gen(function* () {
          const play = yield* draw(narrationBarExhibit, { state, variants: { stage: "alone" } })
          yield* Effect.andThen(TestClock.adjust(3000), TestHost.settle)
          return play
        })
      const paused = yield* current("paused")
      yield* paused.expect(said("current")).toHaveCount(1)
      yield* paused.expect(named("Play")).toExist()
      for (const state of ["ready", "ended", "still"]) {
        const play = yield* current(state)
        yield* play.expect(said("waiting")).toBeAbsent()
      }
    }).pipe(Effect.scoped, Effect.provide(TestLive))
  )

  it.effect("offers to turn the sound off only when there's some", () =>
    Effect.gen(function* () {
      for (const surface of narrationBarExhibit.surfaces) {
        const text = yield* draw(narrationBarExhibit, { surface })
        yield* text.expect(named("Voice")).toBeAbsent()
        const voice = yield* draw(narrationBarExhibit, { surface, variants: { voice: "voice" } })
        yield* voice.click(named("Voice"))
        yield* voice.expect(named("Voice")).toHaveAttributes({ "aria-pressed": "false" })
      }
    }).pipe(Effect.scoped, Effect.provide(TestLive))
  )
})

const FRAME = 50
