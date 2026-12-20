import type { DisclosureOptions } from "@tutor/design-system/options"
import { type DiagramModel, edgeId } from "../session-shell/beat.logic.ts"
import { type StageGraph, stageGraph } from "../stage/parts.logic.ts"
import type { StageContext } from "../stage/stage.logic.ts"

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
