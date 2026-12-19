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
                  .children(
                    cell.node === undefined
                      ? h.view.style({
                          flexGrow: 1,
                          alignSelf: "center",
                          width: inkOf(cell.edge).thickness,
                          backgroundColor: inkOf(cell.edge).color
                        })
                      : draw(cell.node)
                  )
              )
            ),
            row.below.length > 0 &&
              h.view
                .props({
                  accessible: true,
                  accessibilityLabel: row.below
                    .filter(({ arrives }) => arrives)
                    .map(({ edge }) => edge.words)
                    .join(". ")
                })
                .style({ height: GRAPH_GAP })
                .children(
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
