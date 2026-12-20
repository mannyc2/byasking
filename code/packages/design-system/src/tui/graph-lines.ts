/**
 * A graph in box-drawing characters. `layoutGraph` says which row each thing
 * is in; this turns its fractions into columns and draws the edges between
 * two rows. Edges that arrive at one thing share a line, and lines that
 * would run over each other each get a row of their own.
 */
import { type GraphCell, type GraphEdge, type GraphOptions, type GraphRow, layoutGraph } from "../options/graph.ts"
import { signalHue } from "../options/signal.ts"

/** Where a cell sits, in columns. `middle` is the column its edges leave from and arrive at. */
export interface PlacedCell {
  readonly cell: GraphCell
  readonly start: number
  readonly width: number
  readonly middle: number
}

/** One character of an edge, and the edge it's part of. */
export interface EdgeGlyph {
  readonly text: string
  readonly edge?: GraphEdge
}

export interface PlacedRow {
  readonly cells: ReadonlyArray<PlacedCell>
  /** The lines between this row and the next, a glyph per column. */
  readonly gap: ReadonlyArray<ReadonlyArray<EdgeGlyph>>
}

/** A blank column after every cell, so two things side by side don't touch. */
export const CELL_GAP = 1

const place = (cell: GraphCell, columns: number): PlacedCell => {
  const start = Math.round((cell.middle - cell.width / 2) * columns)
  const width = Math.max(1, Math.round((cell.middle + cell.width / 2) * columns) - start)
  return { cell, start, width, middle: start + Math.floor((width - CELL_GAP) / 2) }
}

const UP = 1
const DOWN = 2
const LEFT = 4
const RIGHT = 8

/** By bits: up, down, left and right. */
const LIGHT = " ╵╷│╴╯╮┤╶╰╭├─┴┬┼"
const HEAVY = " ╹╻┃╸┛┓┫╺┗┏┣━┻┳╋"
const DASHED: Readonly<Record<number, string>> = { [UP | DOWN]: "┆", [LEFT | RIGHT]: "┄" }

interface Draft {
  bits: number
  edge?: GraphEdge
  against?: boolean
}

interface Wire {
  readonly edge: GraphEdge
  readonly from: number
  readonly to: number
  readonly arrives: boolean
}

/** Wires that end in one place, and the columns they cover. */
interface Bundle {
  readonly wires: ReadonlyArray<Wire>
  readonly to: number
  readonly left: number
  readonly right: number
}

const bundles = (wires: ReadonlyArray<Wire>): ReadonlyArray<Bundle> =>
  [...new Set(wires.map(({ to }) => to))].map((to) => {
    const here = wires.filter((wire) => wire.to === to)
    const ends = [to, ...here.map(({ from }) => from)]
    return { wires: here, to, left: Math.min(...ends), right: Math.max(...ends) }
  })

/** A row for each bundle: the highest one where it runs over nothing else. */
const lanes = (all: ReadonlyArray<Bundle>): ReadonlyArray<{ readonly bundle: Bundle; readonly lane: number }> => {
  const taken: Array<Array<Bundle>> = []
  return [...all]
    .sort((a, b) => a.left - b.left)
    .map((bundle) => {
      const free = taken.findIndex((lane) =>
        lane.every((other) => bundle.left > other.right || bundle.right < other.left)
      )
      const lane = free === -1 ? taken.length : free
      ;(taken[lane] ??= []).push(bundle)
      return { bundle, lane }
    })
}

const isMarked = (edge: GraphEdge | undefined) => signalHue(edge?.signal) !== undefined

const glyphOf = ({ against, bits, edge }: Draft): EdgeGlyph => {
  if (bits === 0) return { text: " " }
  const named = edge === undefined ? {} : { edge }
  if (against === true) return { text: "╳", ...named }
  const own = edge?.signal?.state === "own" ? DASHED[bits] : undefined
  return { text: own ?? (isMarked(edge) ? HEAVY : LIGHT)[bits] ?? " ", ...named }
}

const gapLines = (wires: ReadonlyArray<Wire>, columns: number): ReadonlyArray<ReadonlyArray<EdgeGlyph>> => {
  if (wires.length === 0) return []
  const placed = lanes(bundles(wires))
  const depth = Math.max(...placed.map(({ lane }) => lane)) + 1
  const drafts = Array.from({ length: depth + 1 }, () => Array.from({ length: columns }, (): Draft => ({ bits: 0 })))
  const add = (row: number, column: number, bits: number, edge: GraphEdge) => {
    const draft = drafts[row]?.[column]
    if (draft === undefined) return
    draft.bits |= bits
    // Where edges share a cell, the one the caption names shows.
    if (draft.edge === undefined || isMarked(edge)) draft.edge = edge
  }
  for (const { bundle, lane } of placed) {
    for (const { edge, from, to } of bundle.wires) {
      for (let row = 0; row < lane; row++) add(row, from, UP | DOWN, edge)
      add(lane, from, UP | (to === from ? DOWN : to > from ? RIGHT : LEFT), edge)
      for (let x = Math.min(from, to) + 1; x < Math.max(from, to); x++) add(lane, x, LEFT | RIGHT, edge)
      if (to !== from) add(lane, to, DOWN | (to > from ? LEFT : RIGHT), edge)
      for (let row = lane + 1; row <= depth; row++) add(row, to, UP | DOWN, edge)
      const struck = drafts[lane]?.[Math.round((from + to) / 2)]
      if (edge.against === true && struck !== undefined) struck.against = true
    }
  }
  const arrow = (column: number): Wire | undefined => wires.find((wire) => wire.arrives && wire.to === column)
  return drafts.map((line, row) =>
    line.map((draft, column) => {
      const end = row === depth ? arrow(column) : undefined
      return end === undefined ? glyphOf(draft) : { text: "▼", edge: draft.edge ?? end.edge }
    })
  )
}

/** The whole graph in columns: where every cell goes, and what's drawn between the rows. */
export const placeGraph = (o: Pick<GraphOptions, "nodes" | "edges">, columns: number): ReadonlyArray<PlacedRow> => {
  const laid: ReadonlyArray<GraphRow> = layoutGraph(o)
  const placed = laid.map((row) => row.cells.map((cell) => place(cell, columns)))
  const columnOf = (row: number, at: number) =>
    placed[row]?.find(({ cell }) => cell.middle === at)?.middle ?? Math.round(at * (columns - 1))
  return laid.map((row, i) => ({
    cells: placed[i] ?? [],
    gap: gapLines(
      row.below.map(({ arrives, edge, from, to }) => ({
        edge,
        arrives,
        from: columnOf(i, from),
        to: columnOf(i + 1, to)
      })),
      columns
    )
  }))
}

/** Words on lines no longer than `width`. A word longer than a line is cut. */
export const wrapWords = (words: string, width: number): ReadonlyArray<string> => {
  const lines: Array<string> = []
  for (const word of words.split(/\s+/).filter((each) => each !== "")) {
    const last = lines.at(-1)
    if (last !== undefined && last.length + 1 + word.length <= width) lines[lines.length - 1] = `${last} ${word}`
    else for (let at = 0; at < word.length; at += width) lines.push(word.slice(at, at + width))
  }
  return lines.length === 0 ? [""] : lines
}

/** A box around words, `width` across and `height` lines of words high. */
const boxed = (words: ReadonlyArray<string>, width: number, height: number): ReadonlyArray<string> => [
  `┌${"─".repeat(width - 2)}┐`,
  ...Array.from({ length: height }, (_, i) => `│ ${(words[i] ?? "").padEnd(width - 4)} │`),
  `└${"─".repeat(width - 2)}┘`
]

const MIN_BOX = 5

/** The graph as plain text, for a script or a log. `label` gives each thing's words. */
export const graphText = (
  o: Pick<GraphOptions, "nodes" | "edges">,
  label: (node: string) => string,
  columns: number
): string =>
  placeGraph(o, columns)
    .flatMap(({ cells, gap }) => {
      const drawn = cells.map(({ cell, middle, width }) => {
        if (cell.node === undefined) return { middle, words: undefined, inner: 1 }
        const words = wrapWords(label(cell.node), Math.max(MIN_BOX, width - CELL_GAP) - 4)
        return { middle, words, inner: Math.max(...words.map(({ length }) => length)) + 4 }
      })
      const height = Math.max(1, ...drawn.map(({ words }) => words?.length ?? 0))
      const blocks = drawn.map(({ inner, middle, words }) => ({
        start: middle - Math.floor((inner - 1) / 2),
        lines: words === undefined ? Array.from({ length: height + 2 }, () => "│") : boxed(words, inner, height)
      }))
      const body = Array.from({ length: height + 2 }, (_, row) =>
        blocks.reduce((line, block) => line.padEnd(block.start) + (block.lines[row] ?? ""), "")
      )
      return [...body, ...gap.map((line) => line.map(({ text }) => text).join(""))]
    })
    .map((line) => line.trimEnd())
    .join("\n")
