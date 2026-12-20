/**
 * The tutor's compact diagram, nodes and what they lead to, as the engine's flowchart. A part's signal and who made it
 * travel as class names, so the model says what a part is and the tutor's look says how that is drawn.
 */
import type { Model_ as Flowchart } from "@effect-diagram/types/types/flowchart"
import type { Signal } from "@tutor/design-system/options"
import { partKey, signalClass } from "./look.ts"
import type { DiagramDirection, DiagramSource, SimpleDiagramEdge } from "./types.ts"

export type SimpleDiagram = Extract<DiagramSource, { readonly _tag: "Simple" }>

const FLOW = { down: "TB", up: "BT", right: "LR", left: "RL" } as const satisfies Record<DiagramDirection, string>

/** An edge's signal, by the id a beat gives it or by its key in the flowchart. */
const edgeSignal = (signals: SimpleDiagram["signals"], { from, to }: SimpleDiagramEdge): Signal | undefined => {
  const id = `${from}>${to}`
  return signals[id] ?? signals[partKey(id)]
}

const classOf = (...names: ReadonlyArray<string>): { readonly class?: string } => {
  const all = names.filter((name) => name !== "").join(" ")
  return all === "" ? {} : { class: all }
}

/**
 * The flowchart a simple diagram draws as. An edge that argues against what it leads to ends in a cross rather than an
 * arrow. With no direction given, the engine picks one for the width it draws at.
 */
export const simpleToFlowchart = ({ direction, edges, label, nodes, signals }: SimpleDiagram): Flowchart => ({
  title: label,
  ...(direction === undefined ? {} : { layout: { direction: FLOW[direction] } }),
  nodes: nodes.map(({ id, madeBy, text }) => ({
    id,
    label: text,
    ...classOf(signalClass(signals[id]), `made-${madeBy}`)
  })),
  edges: edges.map((edge) => ({
    from: edge.from,
    to: edge.to,
    ...(edge.words === undefined ? {} : { label: edge.words }),
    ...(edge.against === true ? { head: "cross" as const } : {}),
    ...classOf(signalClass(edgeSignal(signals, edge)), edge.against === true ? "against" : "")
  }))
})
