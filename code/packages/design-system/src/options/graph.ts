/**
 * Things that lead to other things: premises to a conclusion, a skill to the
 * ones that need it. It reads top to bottom, and each thing sits just above
 * the first one it leads to.
 *
 * Each row shares the width between its cells, and the edges run in the gaps
 * between rows. So every position is a fraction of the width, whatever the
 * words are and however tall they make a row.
 */
import type { Signal } from "./signal.ts"

export interface GraphEdge {
  readonly from: string
  readonly to: string
  /** The edge in words, for screen readers: "The first premise supports the conclusion". */
  readonly words: string
  /** It argues against what it leads to. Drawn with a strike across it. */
  readonly against?: boolean
  /** The caption names this edge, so it takes the signal's hue and more weight. */
  readonly signal?: Signal | undefined
}

export interface GraphOptions {
  readonly label: string
  /** In the order they should sit, where the edges leave a choice. */
  readonly nodes: ReadonlyArray<string>
  /** None may lead back to where it started. One that does isn't drawn. */
  readonly edges: ReadonlyArray<GraphEdge>
}

/** A place in a row: a node, or an edge passing through on its way further down. */
export interface GraphCell {
  readonly key: string
  readonly node?: string
  readonly edge?: GraphEdge
  /** Its share of the row, and its middle, from 0 to 1. */
  readonly width: number
  readonly middle: number
}

/** An edge's way across one gap between rows, as fractions of the width. */
export interface GraphStretch {
  readonly edge: GraphEdge
  readonly from: number
  readonly to: number
  /** The stretch that arrives, which ends in an arrowhead. */
  readonly arrives: boolean
}

export interface GraphRow {
  readonly cells: ReadonlyArray<GraphCell>
  /** What crosses the gap below. Empty under the last row. */
  readonly below: ReadonlyArray<GraphStretch>
}

/** An edge passing through takes this much of what a node takes. */
const PASSING = 0.3

/** How many rows of things a node has below it. An edge that closes a loop is left out. */
const rowsBelow = (nodes: ReadonlyArray<string>, edges: ReadonlyArray<GraphEdge>) => {
  const known = new Set(nodes)
  const depth = new Map<string, number>()
  const open = new Set<string>()
  const drawn: Array<GraphEdge> = []
  const visit = (node: string): number => {
    const done = depth.get(node)
    if (done !== undefined) return done
    open.add(node)
    let below = 0
    for (const edge of edges) {
      if (edge.from !== node || !known.has(edge.to) || open.has(edge.to)) continue
      drawn.push(edge)
      below = Math.max(below, visit(edge.to) + 1)
    }
    open.delete(node)
    depth.set(node, below)
    return below
  }
  nodes.forEach(visit)
  return { depth, drawn }
}

/** A cell before it has a place. */
interface Slot extends Omit<GraphCell, "width" | "middle"> {
  /** The keys of what leads here from the row above. */
  readonly above: ReadonlyArray<string>
}

const placed = (slots: ReadonlyArray<Slot>): ReadonlyArray<GraphCell & Slot> => {
  const weight = (slot: Slot) => (slot.node === undefined ? PASSING : 1)
  const total = slots.reduce((sum, slot) => sum + weight(slot), 0)
  let start = 0
  return slots.map((slot) => {
    const width = weight(slot) / total
    const middle = start + width / 2
    start += width
    return { ...slot, width, middle }
  })
}

/** Lays the graph out in rows. */
export const layoutGraph = ({ edges, nodes }: Pick<GraphOptions, "nodes" | "edges">): ReadonlyArray<GraphRow> => {
  const { depth, drawn } = rowsBelow(nodes, edges)
  const last = Math.max(0, ...depth.values())
  const rowOf = (node: string) => last - (depth.get(node) ?? 0)
  const passing = (edge: GraphEdge, row: number) => `${edge.from}>${edge.to}@${row}`
  /** The key of what an edge looks like in a row: a node at its ends, and a slot of its own between. */
  const keyIn = (edge: GraphEdge, row: number) =>
    row === rowOf(edge.from) ? edge.from : row === rowOf(edge.to) ? edge.to : passing(edge, row)

  const rows: Array<ReadonlyArray<GraphCell & Slot>> = []
  for (let row = 0; row <= last; row++) {
    const middles = new Map(rows[row - 1]?.map(({ key, middle }) => [key, middle]))
    const above = (key: string) =>
      drawn
        .filter((edge) => rowOf(edge.from) < row && row <= rowOf(edge.to) && keyIn(edge, row) === key)
        .map((edge) => keyIn(edge, row - 1))
    const slots: ReadonlyArray<Slot> = [
      ...nodes.filter((node) => rowOf(node) === row).map((node) => ({ key: node, node, above: above(node) })),
      ...drawn
        .filter((edge) => rowOf(edge.from) < row && row < rowOf(edge.to))
        .map((edge) => ({ key: passing(edge, row), edge, above: above(passing(edge, row)) }))
    ]
    // Under the middle of what leads to it, so fewer edges cross. What nothing leads to keeps its place.
    const pull = (slot: Slot, index: number) => {
      const from = slot.above.map((key) => middles.get(key) ?? 0.5)
      return from.length === 0 ? (index + 0.5) / slots.length : from.reduce((a, b) => a + b, 0) / from.length
    }
    rows.push(
      placed(
        slots
          .map((slot, index) => ({ slot, at: pull(slot, index) }))
          .sort((a, b) => a.at - b.at)
          .map(({ slot }) => slot)
      )
    )
  }

  return rows.map((cells, row) => {
    const next = rows[row + 1]
    const middleOf = (line: typeof cells | undefined, key: string) =>
      line?.find((cell) => cell.key === key)?.middle ?? 0.5
    return {
      cells,
      below:
        next === undefined
          ? []
          : drawn
              .filter((edge) => rowOf(edge.from) <= row && row < rowOf(edge.to))
              .map((edge) => ({
                edge,
                from: middleOf(cells, keyIn(edge, row)),
                to: middleOf(next, keyIn(edge, row + 1)),
                arrives: row + 1 === rowOf(edge.to)
              }))
    }
  })
}

/** The height of the gap that edges cross between two rows. */
export const GRAPH_GAP = 44
