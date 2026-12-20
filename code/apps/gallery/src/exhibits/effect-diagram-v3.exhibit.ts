/** effect-diagram v3 on the stage: five of its types, drawn once or on a live board, from a model or from Mermaid. */
import * as Board from "@effect-diagram/board/Board"
import * as Layers from "@effect-diagram/board/Layers"
import * as Diagram from "@effect-diagram/core/Diagram"
import * as Mermaid from "@effect-diagram/core/Mermaid"
import * as Types from "@effect-diagram/types/Types"
import {
  DiagramModel,
  type DiagramSceneOptions,
  diagramToFlowchartModel,
  stagedLook
} from "@tutor/ui/session-stage/logic"
import * as Ios from "@tutor/ui/session-stage/native"
import { DiagramScene } from "@tutor/ui/session-stage/web"
import { Effect, Result, Schema } from "effect"
import { AsyncResult, Atom, AtomRegistry } from "effect/reactivity"
import { Component, UiAtom, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { defineExhibit, type RenderContext, type VariantAxis, variantValue } from "../core/exhibit.ts"
import { SESSION_SURFACES } from "./cont-session-samples.exhibit.ts"

const Type = Schema.Literals(["flowchart", "sequence", "timeline", "mindmap", "xychart"])
type Type = typeof Type.Type

interface Sample {
  readonly diagram: DiagramModel
  /** The same kind of diagram as someone might paste it. */
  readonly mermaid: string
}

const lines = (...texts: ReadonlyArray<string>) => texts.map((text) => ({ text, depth: 0 }))

/** A diagram of another type. The phone has only its words, unless it comes with nodes our own graph can draw. */
const typed = (
  type: Type,
  model: unknown,
  mermaid: string,
  rest: Pick<DiagramModel, "label" | "outline" | "signals"> & Partial<DiagramModel>
): Sample => ({
  diagram: { _tag: "Diagram", nodes: [], edges: [], ...rest, diagramType: type, spec: { _tag: "Model", type, model } },
  mermaid
})

const linked = { link: "link1" } as const

const flowchart: Sample = {
  diagram: {
    _tag: "Diagram",
    label: "How opinion becomes knowledge",
    nodes: [
      { id: "luck", text: "Right by luck", madeBy: "learner" },
      { id: "opinion", text: "True opinion", madeBy: "source" },
      { id: "why", text: "Working out why", madeBy: "source" },
      { id: "told", text: "Being told the answer", madeBy: "source" },
      { id: "knowledge", text: "Knowledge", madeBy: "source" }
    ],
    edges: [
      { from: "luck", to: "opinion" },
      { from: "opinion", to: "why" },
      { from: "told", to: "knowledge", against: true },
      { from: "why", to: "knowledge" }
    ],
    outline: lines("A true opinion can be right by luck", "Working out why ties it down, so it's knowledge"),
    signals: { why: linked, "why>knowledge": linked, told: { state: "conflict" }, knowledge: { state: "agree" } }
  },
  mermaid: `flowchart TD
    opinion[True opinion] --> why[Working out why]
    questions[Socrates' questions] --> why --> knowledge[Knowledge]`
}

const says = (id: string, from: string, to: string, text: string) => ({ type: "message", id, from, to, text })

const sequence = typed(
  "sequence",
  {
    participants: ["Socrates", "Boy"].map((id) => ({ id, label: id })),
    steps: [
      says("ask", "Socrates", "Boy", "Which side doubles the square?"),
      says("guess", "Boy", "Socrates", "One twice as long"),
      says("check", "Socrates", "Boy", "So how big is it now?"),
      says("doubt", "Boy", "Socrates", "Four times. I don't know.")
    ]
  },
  `sequenceDiagram
    Socrates->>Boy: Which side doubles the square?
    Boy->>Socrates: One twice as long`,
  {
    label: "Socrates questions the boy",
    outline: lines("The boy says a side twice as long doubles the square", "He sees it's four times as big"),
    signals: { doubt: linked }
  }
)

const timeline = typed(
  "timeline",
  {
    periods: [
      { id: "sure", name: "Sure", events: ["Says twice the side"] },
      { id: "stuck", name: "Stuck", events: ["Counts four squares", "Says he doesn't know"] },
      { id: "found", name: "Found it", events: ["Draws the diagonal"] }
    ]
  },
  `timeline
    Sure : Says twice the side
    Stuck : Counts four squares : Says he doesn't know`,
  {
    label: "How the boy's answer changes",
    outline: lines("He's sure it's twice the side", "He counts four squares, so he's stuck", "He finds the diagonal"),
    signals: { stuck: { state: "attention" } }
  }
)

const ideas = [
  { id: "virtue", label: "Can virtue be taught?" },
  { id: "knowledge", label: "It's knowledge", parent: "virtue" },
  { id: "teachers", label: "Then it has teachers", parent: "knowledge" },
  { id: "opinion", label: "It's true opinion", parent: "virtue" },
  { id: "gift", label: "Then it's a gift", parent: "opinion" }
]

const mindmap = typed(
  "mindmap",
  { nodes: ideas },
  `mindmap
    root((Can virtue be taught?))
      It's knowledge
      It's true opinion`,
  {
    label: "Can virtue be taught?",
    nodes: ideas.map(({ id, label }) => ({ id, text: label, madeBy: "source" })),
    edges: ideas.flatMap(({ id, parent }) => (parent === undefined ? [] : [{ from: parent, to: id }])),
    outline: lines("If it's knowledge, it has teachers", "If it's true opinion, it's a gift"),
    signals: { knowledge: linked, opinion: { link: "link2" } }
  }
)

const xychart = typed(
  "xychart",
  {
    y: { title: "Chance of recall, %", min: 0, max: 100 },
    series: [
      { id: "reviewed", kind: "bar", title: "Reviewed on day 3" },
      { id: "left", kind: "line", title: "Not reviewed" }
    ],
    rows: [
      { label: "Today", values: [100, 100] },
      { label: "Day 3", values: [98, 90] },
      { label: "Day 10", values: [90, 70] }
    ]
  },
  `xychart-beta
    x-axis ["Today", "Day 3", "Day 10"]
    line [100, 90, 70]`,
  {
    label: "How a review slows forgetting",
    outline: lines("Reviewed on day 3, the chance of recall is 90% on day 10", "Not reviewed, it falls to 70%"),
    signals: { left: { link: "link2" } }
  }
)

const SAMPLES: Readonly<Record<Type, Sample>> = { flowchart, sequence, timeline, mindmap, xychart }

const PROBLEMS: NonNullable<DiagramModel["problems"]> = [
  { code: "unknown-ref", severity: "error", at: "/edges/1", message: "An arrow leads to a part that isn't there" },
  { code: "small-text", severity: "warning", at: "/look", message: "Some words are too small to read on a phone" }
]

/* ---- the live board ---- */

const Shown = Schema.Struct({ instance: Schema.String, diagram: DiagramModel })

const readMermaid = Mermaid.read(Types.all)

/** A board on a diagram's own type. A press pins any part, so even one that can't be moved can be picked. */
const openBoard = ({ diagram }: typeof Shown.Type) => {
  const { diagramType = "flowchart", signals, spec } = diagram
  const type: Types.Entry["mermaid"]["diagram"] = Types.byFolder[diagramType].mermaid.diagram
  const read =
    spec?._tag === "Mermaid"
      ? Result.map(readMermaid(spec.text), ({ model }) => model)
      : Diagram.check(type, spec?._tag === "Model" ? spec.model : diagramToFlowchartModel(diagram))
  return Effect.flatMap(Effect.fromResult(read), (model) =>
    Board.make(type, model, { look: stagedLook({ signals, focused: false }), pin: true })
  )
}

const runtime = Atom.runtime(typeof document === "undefined" ? Layers.headless : Layers.browser)

/** One for each drawing on the page, for as long as it's shown. */
const boards = Atom.family((shown: typeof Shown.Type) => runtime.atom(openBoard(shown)))

const Toggled = UiSchema.TaggedEnum({ Toggled: { open: Schema.Boolean } })

const LiveDiagram = Html.component({
  name: "LiveDiagram",
  props: Schema.Struct({ shown: Shown, outlineOpen: Schema.Boolean }),
  model: Schema.Null,
  message: Toggled,
  events: Toggled,
  reads: { board: { provider: UiAtom.family(boards, { name: "LiveDiagramBoard" }), select: (_, { shown }) => shown } }
})
  .make({
    init: () => null,
    update: { Toggled: ($, event) => $.emit(event) },
    view: (h) => {
      const { diagram } = h.props.shown
      const onToggleOutline = (open: boolean) => Toggled.Toggled({ open })
      const scene = { key: "live", label: diagram.label, outlineOpen: h.props.outlineOpen, onToggleOutline }
      return AsyncResult.match(h.reads.board, {
        onInitial: () => DiagramScene(h, { ...scene, diagram: { _tag: "Loading" } }),
        onFailure: () => DiagramScene(h, { ...scene, diagram: { _tag: "CheckFailed", diagram } }),
        onSuccess: ({ value: board }) => DiagramScene(h, { ...scene, diagram: { _tag: "Ready", diagram }, board })
      })
    }
  })
  .pipe(Component.provide(AtomRegistry.layer))

/* ---- the exhibit ---- */

const diagramIn = ({ state, variants }: RenderContext<unknown>): DiagramModel => {
  const asked = variantValue(variants, "type", "flowchart")
  const { diagram, mermaid } = SAMPLES[Schema.is(Type)(asked) ? asked : "flowchart"]
  // Its parts have Mermaid's own ids, so our signals have nothing to be on.
  return state === "mermaid" ? { ...diagram, signals: {}, spec: { _tag: "Mermaid", text: mermaid } } : diagram
}

const sceneOf = <M>(ctx: RenderContext<M>): DiagramSceneOptions<M> => {
  const diagram = diagramIn(ctx)
  const failed = { _tag: "CheckFailed", diagram: { ...diagram, problems: PROBLEMS } } as const
  return {
    key: `effect-diagram:${ctx.instance}`,
    label: diagram.label,
    diagram: ctx.state === "check-failed" ? failed : { _tag: "Ready", diagram },
    outlineOpen: variantValue(ctx.variants, "outline", "closed") === "open",
    onToggleOutline: (open) => ctx.onSync({ variants: { ...ctx.variants, outline: open ? "open" : "closed" } })
  }
}

const isLive = ({ state, variants }: RenderContext<unknown>) =>
  state === "interactive" || (state !== "check-failed" && variantValue(variants, "mode", "once") === "live")

/** A variant with its options in order. The first is the default. */
const axis = (key: string, label: string, names: Readonly<Record<string, string>>): VariantAxis => {
  const options = Object.entries(names).map(([value, name]) => ({ value, label: name }))
  return { key, label, options, defaultValue: options[0]?.value ?? "" }
}

export const effectDiagramExhibit = defineExhibit({
  id: "effect-diagram-v3",
  title: "Effect Diagram v3",
  group: "Session",
  kind: "component",
  summary: "Any of effect-diagram's types in our look, drawn once or on a live board the learner can press and zoom.",
  code: [
    "const board = yield* Board.make(Flowchart, model, { look: tutorLook, pin: true })",
    'DiagramScene(h, { key: "diagram", label, diagram: { _tag: "Ready", diagram }, board, outlineOpen, onToggleOutline })'
  ],
  variants: [
    axis("type", "Type", {
      flowchart: "Flowchart",
      sequence: "Sequence",
      timeline: "Timeline",
      mindmap: "Mind map",
      xychart: "XY chart"
    }),
    axis("mode", "Drawn", { once: "Once, as an SVG", live: "On a live board" }),
    axis("outline", "In words", { closed: "Closed", open: "Open" })
  ],
  states: [
    { id: "ready", label: "Ready", description: "In our look, with the tutor's signals on its parts." },
    { id: "interactive", label: "Interactive", description: "A live board: press a part, walk the parts, and zoom." },
    { id: "mermaid", label: "From Mermaid", description: "The same kind of diagram, read from Mermaid as it's shown." },
    { id: "check-failed", label: "Check failed", description: "What's wrong with it, then the same thing in words." }
  ],
  surfaces: SESSION_SURFACES,
  defaultViewport: "desktop",
  renderWeb: (h, ctx) => {
    const scene = sceneOf(ctx)
    if (!isLive(ctx)) return DiagramScene(h, scene)
    return LiveDiagram(h, {
      key: scene.key,
      props: { shown: { instance: ctx.instance, diagram: diagramIn(ctx) }, outlineOpen: scene.outlineOpen },
      onEmit: { Toggled: ({ open }) => scene.onToggleOutline(open) }
    })
  },
  renderNative: (h, ctx) => Ios.DiagramScene(h, sceneOf(ctx))
})
