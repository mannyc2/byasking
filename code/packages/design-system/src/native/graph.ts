import type { Native } from "@effect/ui-native"
import { GRAPH_GAP, type GraphEdge, type GraphOptions, type GraphStretch, layoutGraph } from "../options/graph.ts"
import { signalHue } from "../options/signal.ts"
import { space } from "../tokens.ts"
import { Measured, type Spot, strokes } from "./stroke.ts"
import { color, hue, kitHelper } from "./theme.ts"

const inkOf = (edge: GraphEdge | undefined) => {
  const drawn = signalHue(edge?.signal)
  return drawn === undefined
    ? { color: color.lineStrong, thickness: 1.5 }
    : { color: hue[drawn].line, thickness: 3, dashed: drawn === "own" }
}

/** Enough 6 pt dashes, 4 pt apart, for any row; the cell cuts off the rest. */
const DASHES = 32

/**
 * An edge passing a row on its way further down. The learner's own is dashed
 * here too (decision 19), and a dashed side of a box isn't drawn on iOS, so
 * it's a column of short pieces.
 */
const Through = <M>(h: Native.Tags<M>, edge: GraphEdge | undefined) => {
  const look = inkOf(edge)
  const line = { flexGrow: 1, alignSelf: "center", width: look.thickness } as const
  return look.dashed === true
    ? h.view
        .style({ ...line, gap: 4, overflow: "hidden" })
        .children(
          Array.from({ length: DASHES }, (_, i) =>
            h.view.key(`dash-${i}`).style({ height: 6, flexShrink: 0, backgroundColor: look.color })
          )
        )
    : h.view.style({ ...line, backgroundColor: look.color })
}

const PIECES = 12

/** The same curve as the web's: it leaves and arrives straight down. */
const curve = ({ from, to }: GraphStretch, width: number): ReadonlyArray<Spot> =>
  Array.from({ length: PIECES + 1 }, (_, i) => {
    const t = i / PIECES
    const at = (a: number, b: number, c: number, d: number) =>
      (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t ** 2 * c + t ** 3 * d
    return { left: at(from, from, to, to) * width, top: at(0, 0.55, 0.45, 1) * GRAPH_GAP }
  })

const ARROW = 5

const arrow = (to: number, width: number): ReadonlyArray<Spot> => [
  { left: to * width - ARROW, top: GRAPH_GAP - ARROW },
  { left: to * width, top: GRAPH_GAP - 1 },
  { left: to * width + ARROW, top: GRAPH_GAP - ARROW }
]

const strike = ({ from, to }: GraphStretch, width: number): ReadonlyArray<Spot> => {
  const middle = ((from + to) / 2) * width
  return [
    { left: middle - 7, top: GRAPH_GAP / 2 + 4 },
    { left: middle + 7, top: GRAPH_GAP / 2 - 4 }
  ]
}

const key = ({ from, to }: GraphEdge) => `${from}>${to}`

/** The space between two rows. VoiceOver stops on it only when something arrives there. */
const Gap = <M>(h: Native.Tags<M>, below: ReadonlyArray<GraphStretch>) => {
  const arrived = below
    .filter(({ arrives }) => arrives)
    .map(({ edge }) => edge.words)
    .join(". ")
  return h.view
    .props({ accessible: arrived !== "", accessibilityLabel: arrived === "" ? undefined : arrived })
    .style({ height: GRAPH_GAP })
}

/** Things and what they lead to. VoiceOver reads the gap between two rows as the edges that arrive there, in words. */
export const Graph = <M, R = never>(
  h: Native.Tags<M>,
  o: GraphOptions,
  draw: (node: string) => Native.NoTextInput<M, R>
) =>
  Measured(kitHelper(h), {
    view: ({ frame, width }) =>
      frame(h.view.props({ role: "group", accessibilityLabel: o.label })).children(
        layoutGraph(o).map((row, i) =>
          h.view.key(`row-${i}`).children(
            h.view.style({ flexDirection: "row", alignItems: "stretch" }).children(
              row.cells.map((cell) =>
                h.view
                  .key(cell.key)
                  .style({ width: `${cell.width * 100}%`, paddingHorizontal: space[2], justifyContent: "center" })
                  .children(cell.node === undefined ? Through(h, cell.edge) : draw(cell.node))
              )
            ),
            row.below.length > 0 &&
              Gap(h, row.below).children(
                // Until its first layout the graph is 0 wide, and every curve would start and end at the left.
                width > 0 &&
                  row.below.map((stretch) =>
                    h.view
                      .key(key(stretch.edge))
                      .children(
                        ...strokes(h, curve(stretch, width), inkOf(stretch.edge)),
                        stretch.arrives &&
                          stretch.edge.against === true &&
                          h.view.children(
                            ...strokes(h, strike(stretch, width), { color: hue.conflict.line, thickness: 2 })
                          ),
                        stretch.arrives &&
                          h.view.children(
                            ...strokes(h, arrow(stretch.to, width), { color: color.textMuted, thickness: 1.5 })
                          )
                      )
                  )
              )
          )
        )
      )
  })
