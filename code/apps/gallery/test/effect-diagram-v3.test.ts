import { describe, expect, it } from "@effect/vitest"
import { Effect, Layer } from "effect"
import { HtmlLocator, HtmlPlay, TestAnimationFrames } from "effect/ui/html/testing"
import { Locator, TestHost } from "effect/ui/testing"
import { DIAGRAM_FAILED } from "@tutor/ui/session-stage/logic"
import { defaultVariants, type Exhibit } from "../src/core/exhibit.ts"
import { encodeFrameHash, type FrameConfig, GalleryBridge } from "../src/core/protocol.ts"
import { diagramSceneExhibit } from "../src/exhibits/cont-session-pictures.exhibit.ts"
import { effectDiagramExhibit } from "../src/exhibits/effect-diagram-v3.exhibit.ts"
import { EXHIBITS } from "../src/exhibits/registry.ts"
import { FramePage } from "../src/frame/FramePage.ts"

/** Decision 14: two values never share a line with a mark between them. */
const SEPARATOR = /\S\s+(·|•|\||\/|—|–|-)\s+\S/

const inFrame = Effect.provide(
  GalleryBridge.layerTest.pipe(Layer.provideMerge(Layer.merge(TestHost.layer(), TestAnimationFrames.layer)))
)

const configOf = (exhibit: Exhibit, shown: Partial<FrameConfig> = {}): FrameConfig => ({
  exhibit: exhibit.id,
  surface: "web-desktop",
  theme: "light",
  cvd: "none",
  reducedMotion: false,
  showParts: false,
  matrix: false,
  state: "ready",
  ...shown,
  variants: { ...defaultVariants(exhibit), ...shown.variants }
})

const draw = (exhibit: Exhibit, shown?: Partial<FrameConfig>) =>
  HtmlPlay.make(FramePage, { hash: encodeFrameHash(configOf(exhibit, shown)) })

/** Every way to pick one option from each variant. */
const combinations = ({ variants }: Exhibit) =>
  variants.reduce<ReadonlyArray<Readonly<Record<string, string>>>>(
    (all, { key, options }) => all.flatMap((picked) => options.map(({ value }) => ({ ...picked, [key]: value }))),
    [{}]
  )

/** A board answers on a fiber of its own, so a page can settle before the answer is in. This settles until it is. */
const settledUntil = (answered: () => boolean) =>
  TestHost.settle.pipe(Effect.repeat({ until: () => answered(), times: 200 }), Effect.asVoid)

const drawing = Locator.className("ed-root")
const ourGraph = Locator.className("p-node")
const board = Locator.attr("role", "application")

describe.each([
  [effectDiagramExhibit.id, effectDiagramExhibit],
  [diagramSceneExhibit.id, diagramSceneExhibit]
] as const)("%s", (_, exhibit) => {
  it("is in the gallery's list, with no separators in what it says about itself", () => {
    expect(EXHIBITS.filter(({ id }) => id === exhibit.id)).toHaveLength(1)
    const said = [
      exhibit.title,
      exhibit.summary,
      ...exhibit.states.flatMap(({ description, label }) => [label, description]),
      ...exhibit.variants.flatMap(({ label, options }) => [label, ...options.map((option) => option.label)])
    ]
    for (const words of said) expect(words).not.toMatch(SEPARATOR)
  })

  it.effect.each(exhibit.surfaces)("draws every variant in every state on %s", (surface) =>
    Effect.forEach(
      exhibit.states.flatMap(({ id }) => combinations(exhibit).map((variants) => ({ state: id, variants }))),
      (shown) =>
        Effect.gen(function* () {
          const { root } = yield* draw(exhibit, { ...shown, surface })
          const where = JSON.stringify(shown)
          const text = root.text()
          expect(text, where).not.toMatch(/There is no exhibit|This exhibit has no|Loading this exhibit/)
          expect(text, where).not.toMatch(SEPARATOR)
          // Words stand in for a drawing only after a failed check, or on iOS for a type it has no drawing of.
          if (surface !== "ios") expect(text.includes(DIAGRAM_FAILED), where).toBe(shown.state === "check-failed")
        }).pipe(Effect.scoped, inFrame),
      { discard: true }
    )
  )
})

describe("effect-diagram-v3", () => {
  const types = ["flowchart", "sequence", "timeline", "mindmap", "xychart"] as const
  const words = {
    flowchart: "Being told the answer",
    sequence: "So how big is it now?",
    timeline: "Counts four squares",
    mindmap: "Then it has teachers",
    xychart: "Reviewed on day 3"
  }

  it.effect.each(types)("draws a %s from its model and from Mermaid, with the real library", (type) =>
    Effect.gen(function* () {
      const ready = yield* draw(effectDiagramExhibit, { variants: { type } })
      expect(ready.root.all(drawing).length).toBeGreaterThan(0)
      expect(ready.root.text()).toContain(words[type])
      const mermaid = yield* draw(effectDiagramExhibit, { state: "mermaid", variants: { type } })
      expect(mermaid.root.all(drawing).length).toBeGreaterThan(0)
      for (const play of [ready, mermaid]) yield* play.expect(ourGraph).toBeAbsent()
    }).pipe(Effect.scoped, inFrame)
  )

  it.effect.each(types)("puts a %s on a live board that zooms, with its words a press away", (type) =>
    Effect.gen(function* () {
      const play = yield* draw(effectDiagramExhibit, { state: "interactive", variants: { type } })
      yield* play.expect(board).toExist()
      const level = () => Locator.textOf(play.root.get(Locator.attr("data-ed-zoom-level")))
      const before = level()
      yield* play.click(HtmlLocator.role("button", { name: "Zoom in" }))
      yield* settledUntil(() => level() !== before)
      expect(Number.parseInt(level())).toBeGreaterThan(Number.parseInt(before))
      yield* play.click(HtmlLocator.role("button", { name: "In words" }))
      yield* play.expect(HtmlLocator.role("button", { name: "In words", expanded: true })).toExist()
    }).pipe(Effect.scoped, inFrame)
  )

  it.effect("has a board of its own for each drawing on the sheet", () =>
    Effect.gen(function* () {
      const play = yield* draw(effectDiagramExhibit, { matrix: true })
      expect(play.root.all(board).length).toBeGreaterThanOrEqual(2)
    }).pipe(Effect.scoped, inFrame)
  )

  it.effect("lists what's wrong after a failed check, on the web and on iOS", () =>
    Effect.gen(function* () {
      for (const surface of ["web-desktop", "ios"] as const) {
        const { root } = yield* draw(effectDiagramExhibit, { surface, state: "check-failed" })
        for (const said of [DIAGRAM_FAILED, "An arrow leads to a part that isn't there.", "A true opinion can be"]) {
          expect(root.text()).toContain(said)
        }
      }
    }).pipe(Effect.scoped, inFrame)
  )
})

describe("diagram-scene", () => {
  it.effect("shows effect-diagram's drawing or our own graph, as its variant says", () =>
    Effect.gen(function* () {
      const v3 = yield* draw(diagramSceneExhibit)
      expect(v3.root.all(drawing).length).toBeGreaterThan(0)
      yield* v3.expect(ourGraph).toBeAbsent()
      const graph = yield* draw(diagramSceneExhibit, { variants: { renderer: "graph" } })
      yield* graph.expect(drawing).toBeAbsent()
      expect(graph.root.all(ourGraph)).toHaveLength(4)
    }).pipe(Effect.scoped, inFrame)
  )

  it.effect("needs our own graph for an answer that's pressed", () =>
    Effect.gen(function* () {
      const play = yield* draw(diagramSceneExhibit, { state: "answering" })
      yield* play.expect(drawing).toBeAbsent()
      yield* play.click(HtmlLocator.role("button", { name: /Working out why/ }))
    }).pipe(Effect.scoped, inFrame)
  )
})
