/**
 * Charts as characters. Each function gives lines of runs, where a run is
 * some text in one ink, so a view colours them and a script prints them.
 */
import { type Bar, barHeights, fractionOf, labelSide, type LinePlotOptions, type PlotLabel } from "../options/plot.ts"

export type PlotInk = "line" | "rule" | "now" | "mark" | "attention" | "label"

export interface PlotRun {
  readonly text: string
  readonly ink: PlotInk
}
export type PlotLine = ReadonlyArray<PlotRun>

export interface PlotSize {
  readonly columns: number
  readonly rows: number
}

interface Cell {
  readonly text: string
  readonly ink: PlotInk
}

/** Neighbouring cells in one ink, as one run. */
const runs = (cells: ReadonlyArray<Cell>): PlotLine => {
  const out: Array<{ text: string; ink: PlotInk }> = []
  for (const { ink, text } of cells) {
    const last = out.at(-1)
    if (last !== undefined && last.ink === ink) last.text += text
    else out.push({ text, ink })
  }
  return out
}

/** A braille character is two dots wide and four high. These are the bits of each, by column and then row. */
const DOTS = [
  [0x01, 0x02, 0x04, 0x40],
  [0x08, 0x10, 0x20, 0x80]
] as const
const BLANK_BRAILLE = 0x2800

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value))

/** The line's height at `x`, or `undefined` outside the points. */
const heightAt = (points: LinePlotOptions["points"], x: number): number | undefined => {
  const after = points.findIndex((point) => point.x >= x)
  const end = points[after]
  if (end === undefined) return undefined
  const start = points[after - 1]
  if (start === undefined) return end.x === x ? end.y : undefined
  return start.y + (end.y - start.y) * fractionOf(x, start.x, end.x)
}

/** The curve in braille dots: which bits each cell has, by row and then column. */
const curveBits = (o: LinePlotOptions, { columns, rows }: PlotSize): ReadonlyArray<ReadonlyArray<number>> => {
  const bits = Array.from({ length: rows }, () => Array.from({ length: columns }, () => 0))
  const bottom = rows * 4 - 1
  const right = columns * 2 - 1
  const path = Array.from({ length: right + 1 }, (_, dot) => {
    const y = heightAt(o.points, o.x.from + (dot / right) * (o.x.to - o.x.from))
    return y === undefined ? undefined : clamp(Math.round((1 - fractionOf(y, o.y.from, o.y.to)) * bottom), 0, bottom)
  })
  path.forEach((at, dot) => {
    if (at === undefined) return
    const before = path[dot - 1] ?? at
    // A steep stretch fills the dots it passes, so the line never breaks up. The dot it left is drawn already.
    const from = before < at ? before + 1 : before > at ? before - 1 : at
    for (let y = Math.min(from, at); y <= Math.max(from, at); y++) {
      const line = bits[Math.floor(y / 4)]
      const column = Math.floor(dot / 2)
      if (line !== undefined) line[column] = (line[column] ?? 0) | (DOTS[dot % 2 === 0 ? 0 : 1][y % 4] ?? 0)
    }
  })
  return bits
}

/** Where a word starts so it hangs on its place and stays inside the chart. */
const startOf = (at: number, length: number, columns: number): number => {
  const column = Math.round(at * (columns - 1))
  const side = labelSide(at)
  const start = side === "start" ? column : side === "end" ? column - length + 1 : column - Math.floor(length / 2)
  return clamp(start, 0, Math.max(0, columns - length))
}

/** Words along one line, each at its place. One that would touch the word before it is left out. */
export const labelLine = (
  labels: ReadonlyArray<{ readonly at: number; readonly label: string }>,
  columns: number
): string => {
  let line = ""
  for (const { at, label } of labels) {
    const start = startOf(at, label.length, columns)
    if (line === "" || start > line.length) line = line.padEnd(start) + label
  }
  return line
}

/** A line shorter than this has no shape left to see. */
const MIN_PLOT = 8

const along = (o: LinePlotOptions) => (label: PlotLabel) => ({ ...label, at: fractionOf(label.at, o.x.from, o.x.to) })

/**
 * One line over time: braille for the curve, a dotted rule for the level to
 * compare with, and an upright rule for now. The name of that level takes its
 * width from the line, so it all fits the columns given.
 */
export const linePlotLines = (o: LinePlotOptions, size: PlotSize): ReadonlyArray<PlotLine> => {
  const { rows } = size
  const columns = Math.max(MIN_PLOT, size.columns - (o.target === undefined ? 0 : o.target.label.length + 1))
  const bits = curveBits(o, { columns, rows })
  const column = (x: number) => clamp(Math.round(fractionOf(x, o.x.from, o.x.to) * (columns - 1)), 0, columns - 1)
  const row = (y: number) => clamp(Math.round((1 - fractionOf(y, o.y.from, o.y.to)) * (rows - 1)), 0, rows - 1)
  const target = o.target === undefined ? undefined : row(o.target.at)
  const now = o.now === undefined ? undefined : column(o.now.at)
  const marks = new Map((o.marks ?? []).map((mark) => [`${row(mark.y)}:${column(mark.x)}`, mark]))
  const cell = (r: number, c: number): Cell => {
    const mark = marks.get(`${r}:${c}`)
    if (mark !== undefined) {
      return { text: mark.form === "dot" ? "●" : "○", ink: mark.attention === true ? "attention" : "mark" }
    }
    const dots = bits[r]?.[c] ?? 0
    if (dots !== 0) return { text: String.fromCharCode(BLANK_BRAILLE + dots), ink: "line" }
    if (c === now) return { text: r === target ? "┼" : "│", ink: "now" }
    return r === target ? { text: "┄", ink: "rule" } : { text: " ", ink: "label" }
  }
  const body = Array.from({ length: rows }, (_, r) => {
    const line = runs(Array.from({ length: columns }, (_cell, c) => cell(r, c)))
    return r === target && o.target !== undefined
      ? [...line, { text: ` ${o.target.label}`, ink: "label" as const }]
      : line
  })
  return [
    ...(o.now === undefined ? [] : [[{ text: labelLine([along(o)(o.now)], columns), ink: "now" as const }]]),
    ...body,
    [{ text: "─".repeat(columns), ink: "rule" }],
    ...(o.ticks === undefined ? [] : [[{ text: labelLine(o.ticks.map(along(o)), columns), ink: "label" as const }]])
  ]
}

const EIGHTHS = ["", "▁", "▂", "▃", "▄", "▅", "▆", "▇", "█"] as const

/** One bar from the top down: full blocks, and an eighth of a cell at its tip. Something is never drawn as nothing. */
export const barColumn = (fraction: number, rows: number, width: number): ReadonlyArray<string> => {
  const eighths = fraction <= 0 ? 0 : Math.max(1, Math.round(clamp(fraction, 0, 1) * rows * 8))
  return Array.from({ length: rows }, (_, r) => {
    const here = clamp(eighths - (rows - 1 - r) * 8, 0, 8)
    return (here === 0 ? " " : (EIGHTHS[here] ?? " ")).repeat(width)
  })
}

/** Amounts on one line: "▁▃█▂". Zero is a blank, so a quiet day reads as one. */
export const sparkline = (bars: ReadonlyArray<Pick<Bar, "value">>): string =>
  barHeights(bars)
    .map((height) => barColumn(height, 1, 1)[0])
    .join("")

/** A chart as plain text, for a script. */
export const plainPlot = (lines: ReadonlyArray<PlotLine>): string =>
  lines
    .map((line) =>
      line
        .map(({ text }) => text)
        .join("")
        .trimEnd()
    )
    .join("\n")
