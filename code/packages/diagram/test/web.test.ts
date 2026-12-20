import * as Board from "@effect-diagram/board/Board"
import * as Layers from "@effect-diagram/board/Layers"
import * as TestBoard from "@effect-diagram/board/ui/testing"
import * as Scene from "@effect-diagram/scene/Scene"
import { expect, layer } from "@effect/vitest"
import { Effect, Layer, Schema, SubscriptionRef } from "effect"
import type { View } from "effect/ui"
import { Html } from "effect/ui/html"
import { TestAnimationFrames } from "effect/ui/html/testing"
import { Locator, TestHost } from "effect/ui/testing"
import { tutorBoardOptions } from "../src/board.ts"
import { drawDiagramResponsive, resolveDiagramType } from "../src/engine.ts"
import { compileDiagramStory } from "../src/story.ts"
import { TutorBoardView, type TutorBoardViewOptions, TutorDiagramView, TutorResponsiveFigure } from "../src/web.ts"
import * as barrel from "../src/index.ts"
import * as web from "../src/web.ts"
import { paradox, steps } from "./fixtures.ts"

const mountBoard = (shown: Omit<TutorBoardViewOptions, "board"> = {}) =>
  Effect.gen(function* () {
    const made = yield* tutorBoardOptions("flowchart", steps, { width: 640 })
    const recorded = yield* Board.makeRecorded(resolveDiagramType("flowchart"))(steps, made.options)
    const board = yield* made.attach(recorded.board)
    return yield* TestBoard.mount(recorded, (h) => TutorBoardView(h, { board, ...shown }))
  })

const picked = (board: Board.Board<unknown>) =>
  Effect.map(SubscriptionRef.get(board.state), ({ selection }) => selection)

const mountPage = (view: <Msg>(h: Html.H<Msg>) => View.Content<Msg>) =>
  TestHost.mount(
    Html.component({ name: "Page", model: Schema.Null, message: Schema.Never }).make({
      init: () => null,
      update: ($) => $.model,
      view: (h) => h.main.children(view(h))
    }),
    {}
  )

const TestPage = Layer.mergeAll(Layers.test, TestAnimationFrames.layer)

layer(TestPage)("TutorBoardView", (it) => {
  it.effect("takes a press, and says what it picked", () =>
    Effect.gen(function* () {
      const t = yield* mountBoard({ label: "Meno's paradox" })
      expect(Locator.textOf(t.page.get(Locator.tag("title")))).toBe("Meno's paradox")
      const { scene } = yield* SubscriptionRef.get(t.board.state)
      const mark = scene.marks.find(({ id }) => id === "nodes/b")!
      const { height, width, x, y } = Scene.bounds([mark])
      yield* t.press({ x: x + width / 2, y: y + height / 2 })
      expect(yield* picked(t.board)).toEqual(["nodes/b"])
      expect(t.said()).toContain("B")
    }).pipe(Effect.provide(TestHost.layer()))
  )

  it.effect("picks a part up, moves it and drops it by the keys alone", () =>
    Effect.gen(function* () {
      const t = yield* mountBoard()
      yield* t.key("End")
      while ((yield* picked(t.board))[0] !== "nodes/b") yield* t.key("ArrowLeft")
      yield* t.key("Space")
      expect((yield* SubscriptionRef.get(t.board.state)).interaction._tag).toBe("Dragging")
      yield* t.key("ArrowUp")
      yield* t.key("Enter")
      const { canUndo, interaction, model } = yield* SubscriptionRef.get(t.board.state)
      expect({ canUndo, held: interaction._tag === "Dragging" }).toEqual({ canUndo: true, held: false })
      expect(model).toMatchObject({ layout: { rules: [{ _tag: "Order", targets: ["b", "a"] }] } })
    }).pipe(Effect.provide(TestHost.layer()))
  )

  it.effect("shows the zoom, and zooms by its keys and its buttons", () =>
    Effect.gen(function* () {
      const t = yield* mountBoard({ zoomHud: true, minimap: true, snapGuides: true })
      const level = () => Locator.textOf(t.page.get(Locator.attr("data-ed-zoom-level")))
      expect(level()).toBe("100%")
      yield* t.zoomKey("+")
      expect(level()).not.toBe("100%")
      yield* t.zoomKey("0")
      expect(level()).toBe("100%")
    }).pipe(Effect.provide(TestHost.layer()))
  )

  it.effect("keeps dashes for the learner's own and hue for signals in the board's chrome", () =>
    Effect.gen(function* () {
      const t = yield* mountBoard()
      const style = t.page.get(Locator.attr("data-ed-plugin", "inkChrome"))
      expect(Locator.textOf(style)).toContain("stroke-dasharray:none!important")
      expect(Locator.textOf(style)).toContain("--ed-accent:var(--n-action")
    }).pipe(Effect.provide(TestHost.layer()))
  )

  it.effect("keeps one view when a page draws it again, its PNG writer included", () =>
    Effect.gen(function* () {
      const made = yield* tutorBoardOptions("flowchart", steps, { width: 640 })
      const recorded = yield* Board.makeRecorded(resolveDiagramType("flowchart"))(steps, made.options)
      const board = yield* made.attach(recorded.board)
      const copy = () => Effect.succeed(new Uint8Array())
      const t = yield* TestBoard.mount(recorded, (h) => TutorBoardView(h, { board, copy, zoomHud: true }))
      yield* t.key("Home")
      yield* t.zoomKey("+")
      expect(t.camera().zoom).toBeGreaterThan(1)
      expect(yield* picked(t.board)).toEqual(["nodes/a"])
    }).pipe(Effect.provide(TestHost.layer()))
  )
})

layer(TestPage)("still views", (it) => {
  it.effect("draws a story's step as one labelled picture", () =>
    Effect.gen(function* () {
      const story = yield* compileDiagramStory("flowchart", steps, [{ id: "b", signals: { b: { state: "agree" } } }])
      const page = yield* mountPage((h) =>
        TutorDiagramView(h, { scene: story.scenes[1]!, label: "After the first step" })
      )
      const svg = page.get(Locator.attr("role", "img"))
      expect(svg.attrs).toMatchObject({ "aria-label": "After the first step" })
      expect(Locator.textOf(svg)).toContain("B")
    }).pipe(Effect.provide(TestHost.layer()))
  )

  it.effect("draws a figure's forms for its box to choose from, still or moving", () =>
    Effect.gen(function* () {
      const forms = yield* drawDiagramResponsive(paradox)
      expect(forms.length).toBeGreaterThan(1)
      const page = yield* mountPage((h) => TutorResponsiveFigure(h, { forms, label: "Meno's paradox" }))
      expect(page.all(Locator.attr("role", "img"))).toHaveLength(forms.length)
      expect(Locator.textOf(page.get(Locator.tag("main")))).toContain("@container")
    }).pipe(Effect.provide(TestHost.layer()))
  )

  it.effect("animates between forms when asked", () =>
    Effect.gen(function* () {
      const forms = yield* drawDiagramResponsive(paradox)
      const page = yield* mountPage((h) => TutorResponsiveFigure(h, { forms, animate: true, key: "figure" }))
      expect(page.all(Locator.attr("role", "img")).length).toBeGreaterThan(0)
    }).pipe(Effect.provide(TestHost.layer()))
  )
})

layer(Layer.empty)("@tutor/diagram", (it) => {
  it("leaves the web's views to @tutor/diagram/web", () => {
    expect(Object.keys(barrel)).toEqual(expect.arrayContaining(["tutorLook", "checkDiagram", "makeTutorBoard"]))
    for (const name of Object.keys(web)) expect(Object.keys(barrel)).not.toContain(name)
  })
})
