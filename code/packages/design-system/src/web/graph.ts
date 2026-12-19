import type { View } from "effect/ui"
import type { Html } from "effect/ui/html"
import { GRAPH_GAP, type GraphOptions, type GraphStretch, layoutGraph } from "../options/graph.ts"
import { percent } from "./plot.ts"
import { signal } from "./signal.ts"

const Stretch = <M>(h: Html.H<M>, { edge, from, to }: GraphStretch) => {
  const [a, b] = [from * 100, to * 100]
  return h.path
    .class("p-edge")
    .attrs({ "data-link": edge.signal?.link, "data-state": edge.signal?.state })
    .attr("d", `M${a} 0C${a} 55 ${b} 45 ${b} 100`)
}

/**
 * Things and what they lead to. `draw` gives what stands for each node,
 * usually a `Node`. The edges are drawn, and also listed in words for
 * screen readers.
 */
export const Graph = <M>(h: Html.H<M>, o: GraphOptions, draw: (node: string) => View.Content<M, never>) =>
  h.div
    .attrs({ role: "group", "aria-label": o.label })
    .style({ "--gap-height": `${GRAPH_GAP}px` })
    .children(
      layoutGraph(o).map((row, i) =>
        h.div.key(`row-${i}`).children(
          h.div.class("p-graph-row").children(
            row.cells.map((cell) =>
              h.div
                .key(cell.key)
                .class("p-graph-cell")
                .style({ width: percent(cell.width) })
                .children(
                  cell.node === undefined
                    ? signal(h.span.class("p-edge-through"), cell.edge?.signal).attr("aria-hidden", "true")
                    : draw(cell.node)
                )
            )
          ),
          row.below.length > 0 &&
            h.div
              .class("p-graph-gap")
              .attr("aria-hidden", "true")
              .children(
                h.svg
                  .attrs({ viewBox: "0 0 100 100", preserveAspectRatio: "none" })
                  .children(row.below.map((s) => Stretch(h, s).key(`${s.edge.from}>${s.edge.to}`))),
                row.below
                  .filter(({ arrives, edge }) => arrives && edge.against === true)
                  .map((s) =>
                    h.span
                      .key(`against:${s.edge.from}>${s.edge.to}`)
                      .class("p-edge-against")
                      .style({ left: percent((s.from + s.to) / 2) })
                  ),
                // One arrowhead for everything that arrives at the same place.
                [...new Set(row.below.filter(({ arrives }) => arrives).map(({ to }) => to))].map((to) =>
                  h.svg
                    .key(`arrow:${to}`)
                    .class("p-edge-arrow")
                    .attr("viewBox", "0 0 10 6")
                    .style({ left: percent(to) })
                    .children(h.path.attr("d", "M1 0.5L5 5L9 0.5"))
                )
              )
        )
      ),
      h.ul.class("p-sr").children(o.edges.map((edge) => h.li.key(`${edge.from}>${edge.to}`).children(edge.words)))
    )
