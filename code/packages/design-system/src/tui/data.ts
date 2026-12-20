/** Charts, graphs and code, in characters. */
import type { OpenTui } from "@effect/ui-opentui"
import { type GraphEdge, type GraphOptions } from "../options/graph.ts"
import { barHeights, type BarPlotOptions, type LinePlotOptions, PLOT_HEIGHT } from "../options/plot.ts"
import { type Signal, signalHue } from "../options/signal.ts"
import { codeLineName, type CodeLineEdit, type CodeLineOptions, type TokenKind } from "../options/stage.ts"
import { focusEdges, Pressable, pressable } from "./action.ts"
import { CELL_GAP, type EdgeGlyph, type PlacedCell, placeGraph } from "./graph-lines.ts"
import { barColumn, linePlotLines, type PlotInk } from "./plot-lines.ts"
import { attribute, color, type ColorRole, hue, ink, signalMarks } from "./theme.ts"

/** Pixels of a chart's height to a row of a terminal. */
const ROW = 20

/** Wide enough for a graph or a chart to read well, and narrow enough for an 80-column window. */
export const DATA_COLUMNS = 72
const PLOT_COLUMNS = 56

const plotInk = {
  line: { fg: color.text },
  rule: { fg: color.lineStrong },
  now: { fg: color.text, attributes: attribute.bold },
  mark: { fg: color.text, attributes: attribute.bold },
  attention: { fg: hue.attention.text, bg: hue.attention.fill, attributes: attribute.bold },
  label: { fg: color.textMuted }
} as const satisfies Record<PlotInk, object>

/** One line over time. The curve is braille, so it bends eight times finer than the cells. */
export const LinePlot = <M>(h: OpenTui.Tags<M>, o: LinePlotOptions & { readonly columns?: number }) =>
  h.box
    .attr("aria-label", o.label)
    .style({ flexDirection: "column", flexShrink: 0 })
    .children(
      linePlotLines(o, {
        columns: o.columns ?? PLOT_COLUMNS,
        rows: Math.max(4, Math.round((o.height ?? PLOT_HEIGHT) / ROW))
      }).map((line, i) =>
        h.text
          .key(`line-${i}`)
          .style({ wrapMode: "none", fg: color.text })
          .children(line.map(({ ink: name, text }, j) => h.span.key(`run-${j}`).style(plotInk[name]).children(text)))
      )
    )

/** Amounts side by side. Each bar is a stop for the keyboard when the page can say more about it. */
export const BarPlot = <M>(h: OpenTui.Tags<M>, o: BarPlotOptions<M>) => {
  const heights = barHeights(o.bars)
  const rows = Math.max(2, Math.round((o.height ?? PLOT_HEIGHT) / ROW / 2))
  const width = Math.max(2, ...o.bars.map(({ tick }) => tick?.length ?? 0))
  return h.box
    .attr("aria-label", o.label)
    .style({ flexDirection: "row", alignItems: "flex-end", flexShrink: 0 })
    .children(
      o.bars.map((bar, i) => {
        const picked = bar.key === o.picked
        const fg = bar.current === true || picked ? color.text : ink.bar
        return pressable(h, o.onPick?.(bar.key), ink.grid)
          .key(bar.key)
          .attr("aria-label", bar.words)
          .attr("aria-pressed", o.onPick === undefined ? undefined : String(picked))
          .style({
            ...focusEdges("transparent"),
            flexDirection: "column",
            flexShrink: 0,
            ...(picked ? { backgroundColor: ink.grid, borderColor: color.text } : {})
          })
          .children(
            barColumn(heights[i] ?? 0, rows, width).map((cells, row) =>
              h.text.key(`row-${row}`).style({ fg, wrapMode: "none" }).children(cells)
            ),
            h.text.key("foot").style({ fg: color.lineStrong, wrapMode: "none" }).children("─".repeat(width)),
            h.text
              .key("tick")
              .style({
                fg: bar.current === true ? color.text : color.textMuted,
                attributes: bar.current === true ? attribute.bold : attribute.none,
                wrapMode: "none"
              })
              .children((bar.tick ?? "").padEnd(width))
          )
      })
    )
}

const edgeInk = (edge: GraphEdge | undefined): ColorRole => {
  const drawn = signalHue(edge?.signal)
  return drawn === undefined ? color.lineStrong : hue[drawn].line
}

/** One line between two rows of a graph, with neighbouring glyphs of one edge as one run. */
const edgeRuns = (glyphs: ReadonlyArray<EdgeGlyph>) => {
  const out: Array<{ text: string; fg: ColorRole }> = []
  for (const { edge, text } of glyphs) {
    const fg = edgeInk(edge)
    const last = out.at(-1)
    if (last !== undefined && (last.fg === fg || text === " ")) last.text += text
    else out.push({ text, fg })
  }
  return out
}

/** An edge going on down, past a row or past a thing that's shorter than the ones beside it. */
const upright = <M>(h: OpenTui.Tags<M>, { middle, start }: PlacedCell, edge: GraphEdge | undefined) =>
  h.box.style({
    flexGrow: 1,
    width: 1,
    marginLeft: middle - start,
    alignSelf: "flex-start",
    border: ["left"],
    borderStyle: signalHue(edge?.signal) === undefined ? "single" : "heavy",
    borderColor: edgeInk(edge)
  })

/** Things and what they lead to, top to bottom, with the edges in box-drawing characters. */
export const Graph = <M, R = never>(
  h: OpenTui.Tags<M>,
  o: GraphOptions & { readonly columns?: number },
  draw: (node: string) => OpenTui.NoTextInput<M, R>
) => {
  const columns = o.columns ?? DATA_COLUMNS
  return h.box
    .attr("aria-label", o.label)
    .style({ flexDirection: "column", flexShrink: 0, width: columns })
    .children(
      placeGraph(o, columns).map(({ cells, gap }, i) =>
        h.box
          .key(`row-${i}`)
          .style({ flexDirection: "column", flexShrink: 0 })
          .children(
            h.box.style({ flexDirection: "row", alignItems: "stretch" }).children(
              cells.map((cell) => {
                const leaves = o.edges.find((edge) => edge.from === cell.cell.node)
                return h.box
                  .key(cell.cell.key)
                  .style({
                    width: cell.width,
                    flexShrink: 0,
                    flexDirection: "column",
                    alignItems: "center",
                    paddingRight: CELL_GAP
                  })
                  .children(
                    cell.cell.node === undefined ? upright(h, cell, cell.cell.edge) : draw(cell.cell.node),
                    cell.cell.node !== undefined && leaves !== undefined && upright(h, cell, leaves)
                  )
              })
            ),
            gap.map((line, row) =>
              h.text
                .key(`gap-${row}`)
                .style({ wrapMode: "none", fg: color.lineStrong })
                .children(edgeRuns(line).map(({ fg, text }, j) => h.span.key(`run-${j}`).style({ fg }).children(text)))
            )
          )
      )
    )
}

/** Children are `CodeLine`s. */
export const Code = <M>(h: OpenTui.Tags<M>, label: string) =>
  h.box
    .attr("aria-label", label)
    .style({ flexDirection: "column", flexShrink: 0, backgroundColor: color.sunken, paddingY: 1 })

const gutter = (s: Signal | undefined) => {
  const drawn = signalHue(s)
  return drawn === undefined ? { bar: " ", fg: color.textMuted } : { bar: "▌", fg: hue[drawn].line }
}

/** The field of a line the learner can change. Escape puts it back. */
const LineField = <M>(
  h: OpenTui.Tags<M>,
  o: CodeLineOptions<M>,
  { onCancel, onSubmit, onUpdate, value }: CodeLineEdit<M>
) => [
  h.input
    .attr("aria-label", codeLineName(o))
    .value(value)
    .focused(true)
    .on("input", (typed) => onUpdate(typed.value))
    .on("enter", () => onSubmit?.())
    .style({
      flexGrow: 1,
      textColor: color.text,
      focusedTextColor: color.text,
      backgroundColor: color.surface,
      focusedBackgroundColor: color.surface,
      cursorColor: color.focus
    }),
  onCancel !== undefined &&
    Pressable(h, {
      label: `Leave ${codeLineName(o).toLowerCase()} as it was`,
      icon: "close",
      emphasis: "bare",
      onPress: onCancel
    })
]

const NUMBER_WIDTH = 4

/**
 * A numbered line. Its signal is a bar and a glyph in the gutter, where it
 * shows however long the line is. Children are `Token`s, or the line's text.
 */
export const CodeLine = <M>(h: OpenTui.Tags<M>, o: CodeLineOptions<M>) => {
  const { bar, fg } = gutter(o.signal)
  const drawn = signalHue(o.signal)
  return h.text
    .style({
      fg: o.dimmed === true ? color.textWaiting : color.text,
      wrapMode: "none",
      flexGrow: 1,
      ...(o.signal?.state === "conflict" ? { attributes: attribute.strike } : {})
    })
    .forward((line) =>
      h.box
        .attr("aria-label", codeLineName(o))
        .style({
          flexDirection: "row",
          flexShrink: 0,
          columnGap: 1,
          ...(drawn === undefined || drawn === "own" ? {} : { backgroundColor: hue[drawn].fill })
        })
        .children(
          h.text
            .style({ fg, wrapMode: "none", flexShrink: 0 })
            .children(bar, signalMarks(o.signal).padEnd(2), String(o.number).padStart(NUMBER_WIDTH)),
          o.editable === undefined ? line : LineField(h, o, o.editable)
        )
    )
}

const tokenLook = {
  keyword: { attributes: attribute.bold },
  name: {},
  string: { fg: color.textQuiet },
  comment: { fg: color.textMuted, attributes: attribute.italic },
  plain: {}
} as const satisfies Record<TokenKind, object>

/** A run of code. Colour here is quiet: weight and greys, since a hue would read as a signal. */
export const Token = <M>(h: OpenTui.Tags<M>, kind: TokenKind, value: string) =>
  h.span.style(tokenLook[kind]).children(value)
