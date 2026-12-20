import type { Flowchart } from "@effect-diagram/types/types/flowchart/model"
import { describeSignal, type DisclosureOptions, hasSignal } from "@tutor/design-system/options"
import type { DiagramDirection, DiagramSource } from "@tutor/diagram/types"
import { type DiagramModel, edgeId } from "../session-shell/beat.logic.ts"
import { partsGraph, type StageGraph, stageGraph } from "../stage/parts.logic.ts"
import { partSignal, type StageContext } from "../stage/stage.logic.ts"
import { AGAINST_CLASS, signalClass, type Staging } from "./diagram-scene.look.logic.ts"

export { stagedLook, tutorLook } from "./diagram-scene.look.logic.ts"

export type DiagramState =
  | { readonly _tag: "Loading" }
  | { readonly _tag: "Ready"; readonly diagram: DiagramModel }
  /** The drawing didn't hold up, such as two boxes on top of each other. Its words still do. */
  | { readonly _tag: "CheckFailed"; readonly diagram: DiagramModel }

export interface DiagramSceneOptions<M> extends StageContext<M> {
  /** Stable, and unique in the component that draws it. */
  readonly key: string
  /** What it shows. It's known before the diagram is. */
  readonly label: string
  readonly diagram: DiagramState
  /** The same in words, under the drawing. */
  readonly outlineOpen: boolean
  readonly onToggleOutline: (open: boolean) => M
}

export const DIAGRAM_HEIGHT = 240

export const DIAGRAM_FAILED = "This diagram couldn't be drawn, so here it is in words."

/** A line of the outline, with the ones that belong under it. */
export interface OutlineLine {
  readonly text: string
  readonly under: ReadonlyArray<OutlineLine>
}

type FlatLine = DiagramModel["outline"][number]

/** Every thing, and under it what it leads to. For a diagram that came without an outline of its own. */
const outlineFrom = ({ edges, nodes }: DiagramModel): ReadonlyArray<FlatLine> => {
  const texts = new Map(nodes.map(({ id, text }) => [id, text]))
  return nodes.flatMap(({ id, text }) => [
    { text, depth: 0 },
    ...edges
      .filter(({ from, to }) => from === id && texts.has(to))
      .map(({ against, to, words }) => ({
        text: words ?? `${against === true ? "Argues against" : "Leads to"} ${texts.get(to)}`,
        depth: 1
      }))
  ])
}

/** Lines with a depth, as lists inside lists. A line that skips a depth goes under the one before it. */
const nested = (lines: ReadonlyArray<FlatLine>): ReadonlyArray<OutlineLine> => {
  const [first, ...rest] = lines
  if (first === undefined) return []
  const next = rest.findIndex(({ depth }) => depth <= first.depth)
  const under = next === -1 ? rest : rest.slice(0, next)
  return [{ text: first.text, under: nested(under) }, ...nested(next === -1 ? [] : rest.slice(next))]
}

export const diagramOutline = (diagram: DiagramModel): ReadonlyArray<OutlineLine> =>
  nested(diagram.outline.length > 0 ? diagram.outline : outlineFrom(diagram))

export const diagramGraph = <M>(
  { edges, label, nodes, signals }: DiagramModel,
  stage: StageContext<M> & { readonly key: string }
): StageGraph<M> =>
  stageGraph(
    label,
    nodes.map((node) => ({ ...node, signal: signals[node.id] })),
    edges.map((edge) => ({ ...edge, signal: signals[edgeId(edge)] })),
    stage
  )

export const outlineDisclosure = <M>({
  key,
  onToggleOutline,
  outlineOpen
}: DiagramSceneOptions<M>): DisclosureOptions<M> => ({
  key: `${key}:outline`,
  label: "In words",
  open: outlineOpen,
  onToggle: onToggleOutline
})

/** Whether something in the graph can be pressed: an answer, or a part's menu. A drawing's parts can't be. */
export const takesPresses = <M>({ parts }: StageGraph<M>): boolean =>
  [...parts.values()].some(({ menu, node }) => menu !== undefined || node.onPress !== undefined)

/** A mark between two values in someone else's words. Ours never have one (decision 14). */
const SEPARATOR = /\s+[\u00b7\u2022|/\u2014\u2013-]\s+/g

/** What the check found, worst first, as sentences to put on lines of their own. */
export const problemLines = ({ problems = [] }: DiagramModel): ReadonlyArray<string> => [
  ...new Set(
    (["error", "warning", "info"] as const).flatMap((severity) =>
      problems.filter((problem) => problem.severity === severity).map(({ message }) => sentence(message))
    )
  )
]

const sentence = (words: string): string => {
  const plain = words.trim().replace(SEPARATOR, ", ")
  return `${plain.charAt(0).toUpperCase()}${plain.slice(1)}${/[.!?]$/.test(plain) ? "" : "."}`
}

/** In a sentence or two, why the words stand in for the drawing. Nothing when the drawing is fine. */
export const diagramFailureSummary = (state: DiagramState): string | undefined => {
  if (state._tag !== "CheckFailed") return undefined
  const [first, ...rest] = problemLines(state.diagram)
  if (first === undefined) return DIAGRAM_FAILED
  return rest.length === 0 ? `It has 1 problem. ${first}` : `It has ${rest.length + 1} problems. The first: ${first}`
}

/** What a flowchart of ours is made from: a `DiagramModel`, or a `Simple` source. */
export interface FlowchartParts extends Pick<DiagramModel, "label" | "nodes" | "edges" | "signals"> {
  readonly direction?: DiagramDirection
}

const DIRECTIONS = { down: "TB", up: "BT", right: "LR", left: "RL" } as const satisfies Record<DiagramDirection, string>

/** What the drawing shows, for someone who can't see it: what leads to what, then what each signal says. */
const flowchartWords = ({ edges, label, nodes, signals }: FlowchartParts): string =>
  [
    ...partsGraph(label, nodes, edges).edges.map(({ words }) => words),
    ...nodes.flatMap((node) => {
      const meaning = describeSignal(partSignal({ madeBy: node.madeBy, signal: signals[node.id] }))
      return meaning === undefined ? [] : [`${node.text}: ${meaning}`]
    })
  ]
    .map(sentence)
    .join(" ")

/** Our nodes and edges as effect-diagram's flowchart, with their signals as classes `tutorLook` draws. */
export const diagramToFlowchartModel = (parts: FlowchartParts): Flowchart => {
  const { direction, edges, nodes, signals } = parts
  const known = new Set(nodes.map(({ id }) => id))
  const description = flowchartWords(parts)
  return {
    ...(description === "" ? {} : { description }),
    ...(direction === undefined ? {} : { layout: { direction: DIRECTIONS[direction] } }),
    nodes: nodes.map(({ id, madeBy, text }) => {
      const signal = signalClass(partSignal({ madeBy, signal: signals[id] }))
      return { id, label: text, ...(signal === undefined ? {} : { class: signal }) }
    }),
    edges: edges
      .filter(({ from, to }) => known.has(from) && known.has(to))
      .map((edge) => {
        const against = edge.against === true
        const classes = [against ? AGAINST_CLASS : undefined, signalClass(signals[edgeId(edge)])]
          .filter((name) => name !== undefined)
          .join(" ")
        return {
          from: edge.from,
          to: edge.to,
          ...(classes === "" ? {} : { class: classes }),
          ...(against ? { head: "cross" as const } : {})
        }
      })
  }
}

/** One drawing to make: what's drawn, and what the stage does to it. It's data, so the same one is only drawn once. */
export interface Drawing extends Staging {
  readonly source: DiagramSource
}

export const diagramDrawing = <M>(
  { edges, label, nodes, signals, spec }: DiagramModel,
  { selectedId, state }: StageContext<M>
): Drawing => ({
  source: spec ?? { _tag: "Simple", label, nodes, edges, signals },
  signals: spec === undefined ? {} : signals,
  focused:
    (state === "focusing" || state === "replaying") && hasSignal(Object.values(signals).map((signal) => ({ signal }))),
  ...(selectedId === undefined ? {} : { selectedId })
})
