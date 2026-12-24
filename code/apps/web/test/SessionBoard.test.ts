import * as Text from "@effect-diagram/text/Text"
import { describe, expect, it } from "@effect/vitest"
import { dark, light, opacity } from "@tutor/design-system/tokens"
import { encodeModel, resolveDiagramType } from "@tutor/diagram/engine"
import { tutorLook } from "@tutor/diagram/look"
import { DIAGRAM_TYPES, type DiagramSource, type DiagramTypeName } from "@tutor/diagram/types"
import { NodeId } from "@tutor/domain/beat"
import type { DiagramModel, StageContext } from "@tutor/ui/session-stage/logic"
import { Effect, Schema } from "effect"
import { UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { HtmlLocator, HtmlPlay, HtmlScene } from "effect/ui/html/testing"
import { Locator, TestHost } from "effect/ui/testing"
import { type Board, type BoardSpec, BoardUndrawn } from "../src/session/Board.ts"
import { BoardView } from "../src/session/boardView.ts"
import { draw } from "../src/session/drawing.ts"

const proof: DiagramModel = {
  _tag: "Diagram",
  label: "What the proof needs",
  nodes: [
    { id: "a", text: "Axiom", madeBy: "source" },
    { id: "b", text: "Lemma", madeBy: "tutor", why: "You used it on Tuesday." },
    { id: "mine", text: "My step", madeBy: "learner" }
  ],
  edges: [
    { from: "a", to: "b", words: "The axiom gives the lemma" },
    { from: "b", to: "mine" }
  ],
  outline: [{ text: "Axiom", depth: 0 }],
  signals: { b: { link: "link1" } }
}
/** A diagram that comes as a model, Mermaid or a compact diagram, so the page knows no nodes of it. */
const from = (spec: DiagramSource, over: Partial<DiagramModel> = {}): DiagramModel => ({
  ...proof,
  label: "A diagram",
  nodes: [],
  edges: [],
  signals: {},
  spec,
  ...over
})
const drawn = (diagram: DiagramModel, over: Partial<BoardSpec> = {}) =>
  draw({ beat: "beat-1", diagram, dims: false, width: 680, ...over }).pipe(
    Effect.provideService(Text.TextMetrics, Text.metricsBuiltin)
  )
const paints = ({ scene }: Board) =>
  Object.fromEntries(
    scene.marks.filter(({ role }) => role === "node").map(({ paint, part: key }) => [key?.replace("nodes/", ""), paint])
  )
const texts = ({ scene }: Board) => JSON.stringify(scene.marks.filter(({ _tag }) => _tag === "Text"))

const mermaid = `sequenceDiagram
  participant S as Socrates
  participant M as Meno
  S->>M: What is virtue?
  M-->>S: It differs for each of us`

describe("a diagram on the board", () => {
  it.effect("gives a marked part its hue, the learner's a dashed line with no fill, and dims the rest", () =>
    Effect.gen(function* () {
      const { a, b, mine } = paints(yield* drawn(proof, { dims: true }))
      const resolved = (paint: string | undefined, scheme: "light" | "dark") => {
        const [list = "", step] = (paint ?? "").split(".")
        const palette = scheme === "light" ? tutorLook.light : tutorLook.dark
        const colors = list === "categorical" ? palette?.categorical : palette?.sequential
        return colors?.[Number(step)]
      }
      // One drawing carries both themes, and the page's own decides which shows.
      for (const [scheme, theme] of [
        ["light", light],
        ["dark", dark]
      ] as const) {
        expect(resolved(String(b?.fill), scheme)).toBe(theme.signal.link1.fill)
        expect(resolved(String(b?.stroke), scheme)).toBe(theme.signal.link1.line)
      }
      expect(b?.opacity ?? 1).toBe(1)
      expect(mine).toMatchObject({ fill: "surface", dash: [6, 4] })
      expect(mine?.opacity ?? 1).toBe(1)
      expect(a?.opacity).toBe(opacity.dimmed)
      expect(paints(yield* drawn(proof))["a"]?.opacity ?? 1).toBe(1)
    })
  )

  it.effect("keeps what a screen reader hears of an arrow off the drawing", () =>
    Effect.gen(function* () {
      expect(texts(yield* drawn(proof))).not.toContain("gives the lemma")
    })
  )

  it.effect("lays it out as the tutor's board says: its way, its shapes and its groups", () =>
    Effect.gen(function* () {
      const down = yield* drawn(proof, { board: { direction: "down" } })
      const right = yield* drawn(proof, { board: { direction: "right" } })
      const at = ({ parts }: Board, id: string) => parts.find((part) => part.id === id)!.place
      expect(at(down, "b").y).toBeGreaterThan(at(down, "a").y)
      expect(at(right, "b").x).toBeGreaterThan(at(right, "a").x)
      const grouped = yield* drawn(proof, {
        board: {
          direction: "down",
          groups: [{ id: NodeId.make("g"), label: "Given", nodes: [NodeId.make("a")] }],
          shapes: { b: "diamond" }
        }
      })
      expect(texts(grouped)).toContain("Given")
    })
  )
})

/** Types whose example says everything in one part, or in lines between parts. */
const NOTHING_TO_PRESS: ReadonlyArray<DiagramTypeName> = ["info"]

describe("every type of diagram", () => {
  for (const type of DIAGRAM_TYPES) {
    it.effect(`draws ${type}, and its parts can be pressed by name`, () =>
      Effect.gen(function* () {
        const example = resolveDiagramType(type).guide?.example
        const board = yield* drawn(from({ _tag: "Model", type, model: encodeModel(type, example) }))
        expect(board.type).toBe(type)
        expect(board.scene.width).toBeGreaterThan(0)
        if (NOTHING_TO_PRESS.includes(type)) return
        expect(board.parts.length).toBeGreaterThan(0)
        for (const { place, text } of board.parts) {
          expect(text.trim()).not.toBe("")
          expect(place.width * place.height).toBeGreaterThan(0)
          expect(place.x + place.width).toBeLessThanOrEqual(board.scene.width + 5)
        }
        // No part sits over the middle of another, so a press always means one.
        const middles = board.parts.map(({ place }) => ({
          x: place.x + place.width / 2,
          y: place.y + place.height / 2
        }))
        const covered = middles.filter((middle, i) =>
          board.parts.some(
            ({ place }, j) =>
              j > i &&
              middle.x > place.x &&
              middle.x < place.x + place.width &&
              middle.y > place.y &&
              middle.y < place.y + place.height
          )
        )
        expect(covered).toEqual([])
      })
    )
  }

  it.effect("never calls a part by an id the drawing doesn't say", () =>
    Effect.gen(function* () {
      const example = resolveDiagramType("sequence").guide?.example
      const board = yield* drawn(from({ _tag: "Model", type: "sequence", model: encodeModel("sequence", example) }))
      // Its one block, around the messages that depend on how the order is paid, has no words of its own.
      expect(JSON.stringify(board.model)).toContain("alt")
      expect(board.parts.map(({ text }) => text)).toEqual([
        "Bank",
        "Web app",
        "API",
        "POST /orders",
        "Authorise",
        "Invoice later",
        "201 Created"
      ])
    })
  )

  it.effect("reads Mermaid, with a sequence's messages there to press", () =>
    Effect.gen(function* () {
      const board = yield* drawn(from({ _tag: "Mermaid", text: mermaid }))
      expect(board.type).toBe("sequence")
      expect(board.parts.map(({ text }) => text)).toEqual(
        expect.arrayContaining(["Socrates", "Meno", "What is virtue?", "It differs for each of us"])
      )
    })
  )

  it.effect("draws a compact diagram as a flowchart, for a phone too", () =>
    Effect.gen(function* () {
      const { edges, label, nodes, signals } = proof
      const simple = from({ _tag: "Simple", label, nodes, edges, signals })
      const board = yield* drawn(simple, { width: 340 })
      expect(board.type).toBe("flowchart")
      expect(board.scene.width * board.scene.fit.scale).toBeLessThanOrEqual(340)
      expect(board.parts.map(({ id }) => id)).toEqual(["nodes/a", "nodes/b", "nodes/mine"])
    })
  )

  it.effect("puts the tutor's signals on a type that isn't ours", () =>
    Effect.gen(function* () {
      const spec = { _tag: "Mermaid", text: "flowchart LR\n  a[Know] --> b[Inquire]" } as const
      const plain = paints(yield* drawn(from(spec)))
      const marked = paints(yield* drawn(from(spec, { signals: { b: { state: "conflict" } } }), { dims: true }))
      expect(marked["b"]?.stroke).not.toBe(plain["b"]?.stroke)
      expect(marked["a"]?.opacity).toBe(opacity.dimmed)
    })
  )

  it.effect("draws what it can of a model with a fault that can be mended, and says why when it can't", () =>
    Effect.gen(function* () {
      const dangling = { nodes: [{ id: "a", label: "Know" }], edges: [{ from: "a", to: "nowhere" }] }
      const mended = yield* drawn(from({ _tag: "Model", type: "flowchart", model: dangling }))
      expect(mended.parts.map(({ text }) => text)).toContain("Know")
      const refused = yield* Effect.flip(drawn(from({ _tag: "Mermaid", text: "hello" })))
      expect(refused).toBeInstanceOf(BoardUndrawn)
      expect(refused.problem.trim()).not.toBe("")
    })
  )
})

const Message = UiSchema.TaggedEnum({
  Pressed: { part: Schema.NullOr(Schema.String) },
  Menu: { part: Schema.String, open: Schema.Boolean },
  Acted: { part: Schema.String, action: Schema.String },
  Live: { open: Schema.Boolean },
  Moved: { words: Schema.String }
})
const Model = Schema.Struct({
  picked: Schema.NullOr(Schema.String),
  menu: Schema.NullOr(Schema.String),
  acted: Schema.NullOr(Schema.String),
  live: Schema.Boolean
})

/** The board alone on a page that keeps what's pressed, as the session page does. */
const pageOf = (board: Board, diagram: DiagramModel, state: NonNullable<StageContext<never>["state"]> = "answering") =>
  Html.component({ name: "BoardPage", model: Model, message: Message }).make({
    init: () => ({ picked: null, menu: null, acted: null, live: false }),
    update: {
      Pressed: ($, { part }) => $.evolve({ picked: part }),
      Menu: ($, { open, part }) => $.evolve({ menu: open ? part : null }),
      Acted: ($, { action, part }) => $.evolve({ acted: `${action} ${part}`, menu: null }),
      Live: ($, { open }) => $.evolve({ live: open }),
      Moved: ($) => $.model
    },
    view: (h, { acted, live, menu, picked }) =>
      h.main.children(
        BoardView(h, {
          key: "board",
          board,
          diagram,
          state,
          ...(picked === null ? {} : { selectedId: picked }),
          onPress: (part) => Message.Pressed({ part }),
          menu: {
            open: menu,
            onToggle: (part, open) => Message.Menu({ part, open }),
            onPick: (part, action) => Message.Acted({ part, action })
          },
          live: { open: live, onToggle: (open) => Message.Live({ open }) }
        }),
        h.p.children(acted ?? "")
      )
  })

const button = (name: string) => HtmlLocator.role("button", { name })

describe("the board's parts", () => {
  it.effect("are pressed on a diagram of any type, and the picked one has its menu under the drawing", () =>
    Effect.gen(function* () {
      const diagram = from({ _tag: "Mermaid", text: mermaid })
      const play = yield* HtmlPlay.make(pageOf(yield* drawn(diagram), diagram), {})
      yield* play.expect(HtmlLocator.role("img", { name: "A diagram" })).toExist()
      yield* play.click(button("What is virtue?"))
      yield* play.expect(button("What is virtue?")).toHaveAttribute("aria-pressed", "true")
      yield* play.click(button("Actions for What is virtue?"))
      yield* play.click(HtmlLocator.role("menuitem", { name: "Not what I meant" }))
      yield* play.expect(Locator.text("not-meant steps/", { exact: false })).toExist()
      // Pressed again, it's let go.
      yield* play.click(button("What is virtue?"))
      yield* play.expect(button("Actions for What is virtue?")).toBeAbsent()
    }).pipe(Effect.provide(TestHost.layer()))
  )

  it.effect("are only to look at while an earlier beat is up", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(pageOf(yield* drawn(proof), proof, "replaying"), {})
      s.expect(HtmlLocator.role("img", { name: "What the proof needs" })).toExist()
      s.expect(button("Lemma")).toBeAbsent()
    })
  )

  it.effect("follow the page's theme, dark or light", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(pageOf(yield* drawn(proof), proof), {})
      const styles = s
        .all(Locator.tag("style"))
        .map((style) => Locator.textOf(style))
        .join("")
      expect(styles).toContain("color-scheme:inherit!important")
      expect(styles).toContain('[data-theme="dark"]')
    })
  )
})

describe("the live board", () => {
  it.effect("opens on the same diagram, and goes back to the picture", () =>
    Effect.gen(function* () {
      const diagram = from({ _tag: "Mermaid", text: mermaid })
      const play = yield* HtmlPlay.make(pageOf(yield* drawn(diagram), diagram), {})
      yield* play.click(button("Zoom and move it"))
      yield* play.expect(Locator.attr("data-ed-zoom-level")).toExist()
      yield* play.expect(button("What is virtue?")).toBeAbsent()
      yield* play.click(button("Back to the picture"))
      yield* play.expect(button("What is virtue?")).toExist()
    }).pipe(Effect.provide(TestHost.layer()))
  )
})
