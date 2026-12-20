import { TestDevice } from "@effect/ui-native/testing"
import { Native } from "@effect/ui-native"
import * as Board from "@effect-diagram/board/Board"
import * as TestBoard from "@effect-diagram/board/ui/testing"
import * as Look from "@effect-diagram/scene/Look"
import * as Scene from "@effect-diagram/scene/Scene"
import * as DiagramText from "@effect-diagram/text/Text"
import { Flowchart } from "@effect-diagram/types/types/flowchart"
import { describe, expect, it } from "@effect/vitest"
import type { DiagramProblem, DiagramSource } from "@tutor/diagram/types"
import { Effect, Layer, Schema, SubscriptionRef } from "effect"
import { Route, Router, UiSchema, type View } from "effect/ui"
import { Html } from "effect/ui/html"
import { HtmlLocator, HtmlPlay, TestAnimationFrames } from "effect/ui/html/testing"
import { Locator, Play, TestHost } from "effect/ui/testing"
import * as logic from "../src/session-stage.logic.ts"
import * as native from "../src/session-stage.native.ts"
import * as web from "../src/session-stage.web.ts"

/** Decision 14: two values never share a line with a mark between them. */
const SEPARATOR = /\S\s+(·|•|\||\/|—|–|-)\s+\S/

const diagram: logic.DiagramModel = {
  _tag: "Diagram",
  label: "How opinion becomes knowledge",
  nodes: [
    { id: "opinion", text: "True opinion", madeBy: "source" },
    { id: "why", text: "Working out why", madeBy: "source" },
    { id: "mine", text: "The road to Larissa", madeBy: "learner" },
    { id: "knowledge", text: "Knowledge", madeBy: "source" }
  ],
  edges: [
    { from: "opinion", to: "why" },
    { from: "mine", to: "opinion", against: true },
    { from: "why", to: "knowledge" },
    { from: "why", to: "nowhere" }
  ],
  outline: [{ text: "Working out why ties an opinion down", depth: 0 }],
  signals: { why: { link: "link1" }, "why>knowledge": { link: "link1" }, knowledge: { state: "agree" } }
}

/** One of another type, with no nodes of ours. */
const ofSpec = (spec: DiagramSource): logic.DiagramModel => ({
  ...diagram,
  nodes: [],
  edges: [],
  signals: {},
  spec
})

const sequence = ofSpec({
  _tag: "Model",
  type: "sequence",
  model: {
    participants: [
      { id: "socrates", label: "Socrates" },
      { id: "boy", label: "The boy" }
    ],
    steps: [{ type: "message", from: "socrates", to: "boy", text: "How long is the side?" }]
  }
})
const mermaid = ofSpec({ _tag: "Mermaid", text: "mindmap\n  root((Virtue))\n    Teachable\n    A gift" })

/* ---- pages ---- */

const Said = UiSchema.TaggedEnum({ Said: { what: Schema.String } })
type Said = typeof Said.Type
const say = (what: string): Said => Said.Said({ what })
const page = { name: "Page", model: Schema.String, message: Said }

const onWeb = (draw: (h: Html.H<Said>) => View.Content<Said, never>) =>
  HtmlPlay.make(
    Html.component(page).make({
      init: () => "nothing yet",
      update: (_, { what }) => what,
      view: (h, said) => h.div.children(draw(h), h.p.children(`Said: ${said}`))
    }),
    {}
  )

const onPhone = (draw: (h: Native.Tags<Said>) => Native.NoTextInput<Said, Router.Router>) =>
  Play.make(
    Native.component(page).make({
      init: () => "nothing yet",
      update: (_, { what }) => what,
      view: (h) => h.view.children(draw(h))
    }),
    {}
  )

const PageRoute = Route.union({ Home: Route.make("/"), NotFound: Route.make("/*") })
const inBrowser = Effect.provide(TestHost.layer())
const onDevice = Effect.provide(
  Layer.merge(Router.memory({ routes: PageRoute, url: "/" }), TestDevice.layer("ios")).pipe(
    Layer.provideMerge(TestHost.layer())
  )
)

const options = (state: logic.DiagramState): logic.DiagramSceneOptions<Said> => ({
  key: "diagram",
  label: diagram.label,
  diagram: state,
  outlineOpen: false,
  onToggleOutline: (open) => say(`outline ${open}`)
})
const ready = (model: logic.DiagramModel) => options({ _tag: "Ready", diagram: model })

const drawing = Locator.className("ed-root")
const ourGraph = Locator.className("p-node")

/* ---- what every host shares ---- */

describe("diagramToFlowchartModel", () => {
  it("keeps each node and edge, with its signal as a class", () => {
    const model = logic.diagramToFlowchartModel(diagram)
    expect(model.nodes).toEqual([
      { id: "opinion", label: "True opinion" },
      { id: "why", label: "Working out why", class: "sig-link1" },
      { id: "mine", label: "The road to Larissa", class: "sig-own" },
      { id: "knowledge", label: "Knowledge", class: "sig-agree" }
    ])
    // An edge to something that isn't there is left out, as our own graph does.
    expect(model.edges).toEqual([
      { from: "opinion", to: "why" },
      { from: "mine", to: "opinion", class: "against", head: "cross" },
      { from: "why", to: "knowledge", class: "sig-link1" }
    ])
    expect(Schema.is(Flowchart.schema)(model)).toBe(true)
  })

  it("says what the drawing shows, for someone who can't see it", () => {
    const { description } = logic.diagramToFlowchartModel(diagram)
    expect(description).toContain("“The road to Larissa” argues against “True opinion”.")
    expect(description).toContain("Working out why: first linked idea.")
    expect(description).not.toMatch(SEPARATOR)
  })

  it("takes a direction from a simple source", () => {
    expect(logic.diagramToFlowchartModel({ ...diagram, direction: "right" }).layout).toEqual({ direction: "LR" })
    expect(logic.diagramToFlowchartModel(diagram).layout).toBeUndefined()
  })
})

describe("diagramFailureSummary", () => {
  const problem = (message: string, severity: DiagramProblem["severity"] = "error"): DiagramProblem => ({
    code: "overlap",
    severity,
    at: "/nodes/0",
    message
  })
  const failed = (problems?: ReadonlyArray<DiagramProblem>): logic.DiagramState => ({
    _tag: "CheckFailed",
    diagram: problems === undefined ? diagram : { ...diagram, problems }
  })

  it("says nothing of a diagram that held up, and why one didn't", () => {
    expect(logic.diagramFailureSummary({ _tag: "Ready", diagram })).toBeUndefined()
    expect(logic.diagramFailureSummary({ _tag: "Loading" })).toBeUndefined()
    expect(logic.diagramFailureSummary(failed())).toBe(logic.DIAGRAM_FAILED)
    expect(logic.diagramFailureSummary(failed([problem("two boxes overlap")]))).toBe(
      "It has 1 problem. Two boxes overlap."
    )
  })

  it("puts errors first, once each, and takes separators out of someone else's words", () => {
    const state = failed([
      problem("the text is small", "warning"),
      problem("a · b | c / d — e - f"),
      problem("a · b | c / d — e - f")
    ])
    expect(logic.diagramFailureSummary(state)).toBe("It has 2 problems. The first: A, b, c, d, e, f.")
    expect(logic.problemLines({ ...diagram, problems: [] })).toEqual([])
  })
})

describe("DiagramModel", () => {
  it("reads one from before it had a spec, and one with all of it", () => {
    const decode = Schema.decodeUnknownSync(logic.DiagramModel)
    expect(decode(diagram)).toEqual(diagram)
    const full = {
      ...sequence,
      diagramType: "sequence",
      problems: [{ code: "overlap", severity: "error", at: "", message: "Two boxes overlap." }]
    }
    expect(decode(full)).toEqual(full)
  })
})

describe("tutorLook", () => {
  it("has the contrast effect-diagram asks of a look, in light and dark", () => {
    expect(Look.audit(logic.tutorLook)).toEqual([])
  })

  it("draws the learner's own dashed and unfilled, and nothing else dashed", () => {
    const dashed = logic.tutorLook.rules.filter(({ set }) => set.dash !== undefined)
    expect(dashed.map(({ when }) => when.class)).toEqual(["sig-own"])
    expect(dashed[0]?.set.fill).toBe("surface")
    // A part can be a linked idea and have a state too.
    const both = { ...diagram, signals: { why: { link: "link2", state: "conflict" } } } as const
    expect(logic.diagramToFlowchartModel(both).nodes[1]?.class).toBe("sig-link2 sig-conflict")
  })

  it("finds an edge by its name in a beat, and by effect-diagram's", () => {
    const { rules } = logic.stagedLook({ signals: { "a>b": { link: "link1" } }, focused: false })
    expect(rules.at(-1)?.when.ids).toEqual(["a>b", "a->b"])
  })

  it("gives every signal its own colours in both themes", () => {
    for (const [scheme, palette] of Look.schemesOf(logic.tutorLook)) {
      for (const { set } of logic.tutorLook.rules) {
        for (const name of [set.fill, set.stroke]) {
          if (name === undefined) continue
          expect(Look.colorOf(palette, name), `${name} in ${scheme}`).toMatchObject({ _tag: "Some" })
        }
      }
    }
  })
})

/* ---- drawn once ---- */

describe("DiagramScene with effect-diagram", () => {
  it.effect("draws our nodes and edges as an svg, with the words under it", () =>
    Effect.gen(function* () {
      const play = yield* onWeb((h) => web.DiagramScene(h, ready(diagram)))
      expect(play.root.all(drawing)).not.toEqual([])
      yield* play.expect(ourGraph).toBeAbsent()
      for (const { text } of diagram.nodes) expect(play.root.text()).toContain(text)
      const svg = play.root.all(drawing)[0]
      expect(svg?._tag === "Element" ? svg.attrs["aria-label"] : undefined).toBe(diagram.label)
      yield* play.click(HtmlLocator.role("button", { name: "In words" }))
      yield* play.expect(Locator.text("Said: outline true")).toExist()
    }).pipe(Effect.scoped, inBrowser)
  )

  it.effect.each([
    ["a sequence", sequence, "How long is the side?"],
    ["Mermaid", mermaid, "Teachable"]
  ] as const)("draws %s from its spec", ([, model, words]) =>
    Effect.gen(function* () {
      const play = yield* onWeb((h) => web.DiagramScene(h, ready(model)))
      expect(play.root.all(drawing)).not.toEqual([])
      expect(play.root.text()).toContain(words)
      expect(play.root.text()).not.toContain(logic.DIAGRAM_FAILED)
    }).pipe(Effect.scoped, inBrowser)
  )

  it.effect("marks the selected part with a filter, which the page's style draws as a ring", () =>
    Effect.gen(function* () {
      const filtered = Locator.and(Locator.tag("g"), Locator.attr("filter"))
      const plain = yield* onWeb((h) => web.DiagramScene(h, ready(diagram)))
      yield* plain.expect(filtered).toBeAbsent()
      const picked = yield* onWeb((h) => web.DiagramScene(h, { ...ready(diagram), selectedId: "why" }))
      expect(picked.root.all(filtered).length).toBeGreaterThan(0)
    }).pipe(Effect.scoped, inBrowser)
  )

  it.effect("draws several in one component, each by its own key", () =>
    Effect.gen(function* () {
      const play = yield* onWeb((h) =>
        h.div.children(
          ["first", "second"].flatMap((key) => [
            web.DiagramScene(h, { ...ready(diagram), key }),
            web.DiagramScene(h, { ...ready(sequence), key: `${key}-sequence` })
          ])
        )
      )
      expect(new Set(play.root.all(drawing)).size).toBeGreaterThanOrEqual(4)
    }).pipe(Effect.scoped, inBrowser)
  )

  it.effect("draws our own graph when it's asked to, and while a part takes a press or has a menu", () =>
    Effect.gen(function* () {
      const menu = { open: null, onToggle: (part: string) => say(`menu ${part}`), onPick: () => say("picked") }
      const tutors = { ...diagram, nodes: diagram.nodes.map((node) => ({ ...node, madeBy: "tutor" as const })) }
      const asked = [
        { ...ready(diagram), renderer: "graph" as const },
        { ...ready(diagram), state: "answering" as const, onPress: (part: string | null) => say(`pressed ${part}`) },
        { ...ready(tutors), menu }
      ]
      for (const o of asked) {
        const play = yield* onWeb((h) => web.DiagramScene(h, o))
        yield* play.expect(drawing).toBeAbsent()
        expect(play.root.all(ourGraph)).toHaveLength(diagram.nodes.length)
      }
      // Nothing on a held stage opens, so the drawing is back.
      const held = yield* onWeb((h) => web.DiagramScene(h, { ...ready(tutors), menu, state: "held" }))
      expect(held.root.all(drawing)).not.toEqual([])
    }).pipe(Effect.scoped, inBrowser)
  )

  it.effect("falls back to our graph, or to words, when the spec can't be drawn", () =>
    Effect.gen(function* () {
      const broken: ReadonlyArray<DiagramSource> = [
        { _tag: "Model", type: "flowchart", model: { nodes: "none" } },
        { _tag: "Model", type: "sequence", model: 12 },
        { _tag: "Mermaid", text: "not a diagram" }
      ]
      for (const spec of broken) {
        const graph = yield* onWeb((h) => web.DiagramScene(h, ready({ ...diagram, spec })))
        yield* graph.expect(drawing).toBeAbsent()
        expect(graph.root.all(ourGraph)).toHaveLength(diagram.nodes.length)
        const words = yield* onWeb((h) => web.DiagramScene(h, ready(ofSpec(spec))))
        yield* words.expect(Locator.text(logic.DIAGRAM_FAILED)).toExist()
        expect(words.root.text()).toContain("Working out why ties an opinion down")
      }
    }).pipe(Effect.scoped, inBrowser)
  )
})

/* ---- when the check fails ---- */

describe("DiagramScene after a failed check", () => {
  const failed = options({
    _tag: "CheckFailed",
    diagram: {
      ...diagram,
      problems: [
        { code: "overlap", severity: "error", at: "/nodes/0", message: "Two boxes overlap" },
        { code: "small-text", severity: "warning", at: "/look", message: "The text is small" }
      ]
    }
  })

  it.effect("gives each problem a line of its own, then the words, on the web", () =>
    Effect.gen(function* () {
      const play = yield* onWeb((h) => web.DiagramScene(h, failed))
      for (const line of [logic.DIAGRAM_FAILED, "Two boxes overlap.", "The text is small."]) {
        yield* play.expect(Locator.text(line)).toExist()
      }
      yield* play.expect(Locator.text("Working out why ties an opinion down")).toExist()
      yield* play.expect(drawing).toBeAbsent()
      expect(play.root.text()).not.toMatch(SEPARATOR)
    }).pipe(Effect.scoped, inBrowser)
  )

  it.effect("does the same on iOS, where a diagram of another type is in words", () =>
    Effect.gen(function* () {
      const play = yield* onPhone((h) => native.DiagramScene(h, failed))
      for (const line of [logic.DIAGRAM_FAILED, "Two boxes overlap.", "The text is small."]) {
        yield* play.expect(Locator.text(line)).toExist()
      }
      const words = yield* onPhone((h) => native.DiagramScene(h, ready(sequence)))
      yield* words.expect(Locator.text("Working out why ties an opinion down")).toExist()
    }).pipe(Effect.scoped, onDevice)
  )
})

/* ---- on a live board ---- */

describe("DiagramScene with a live board", () => {
  const onBoard = Effect.provide(Layer.mergeAll(TestHost.layer(), TestAnimationFrames.layer, DiagramText.layerBuiltin))
  const mounted = Effect.gen(function* () {
    const recorded = yield* Board.makeRecorded(Flowchart)(logic.diagramToFlowchartModel(diagram), {
      look: logic.tutorLook,
      width: 720,
      pin: true
    })
    return yield* TestBoard.mount(recorded, (h) =>
      web.DiagramScene(h, {
        key: "diagram",
        label: diagram.label,
        diagram: { _tag: "Ready", diagram },
        outlineOpen: false,
        onToggleOutline: () => undefined as never,
        board: recorded.board
      })
    )
  })
  const selection = (board: TestBoard.TestBoard<typeof Flowchart.schema.Type>) =>
    Effect.map(SubscriptionRef.get(board.board.state), (state) => state.selection)

  it.effect("selects the part that's pressed", () =>
    Effect.gen(function* () {
      const board = yield* mounted
      const { scene } = yield* SubscriptionRef.get(board.board.state)
      const box = Scene.bounds(Scene.ofPart(scene, "nodes/why"))
      yield* board.press({ x: box.x + box.width / 2, y: box.y + box.height / 2 })
      expect(yield* selection(board)).toEqual(["nodes/why"])
      // The page's style makes the board's ring ink by what only the ring is, so this fails if that changes.
      const ring = Locator.and(Locator.tag("rect"), Locator.and(Locator.attr("rx", "6"), Locator.attr("fill", "none")))
      expect(board.page.all(Locator.and(ring, Locator.not(Locator.attr("data-mark"))))).toHaveLength(1)
    }).pipe(Effect.scoped, onBoard)
  )

  it.effect("walks the parts with the keyboard, and says where it is", () =>
    Effect.gen(function* () {
      const board = yield* mounted
      yield* board.focus
      yield* board.key("Home")
      const first = yield* selection(board)
      yield* board.key("ArrowDown")
      const second = yield* selection(board)
      expect(first).toHaveLength(1)
      expect(second).toHaveLength(1)
      expect(second).not.toEqual(first)
      expect(board.said()).not.toBe("")
    }).pipe(Effect.scoped, onBoard)
  )

  it.effect("has its zoom beside it unless the caller says otherwise", () =>
    Effect.gen(function* () {
      const board = yield* mounted
      expect(board.camera().zoom).toBe(1)
      yield* board.click(HtmlLocator.role("button", { name: "Zoom in" }))
      expect(board.camera().zoom).toBeGreaterThan(1)
    }).pipe(Effect.scoped, onBoard)
  )
})
