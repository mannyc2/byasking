/** Small charts. The shapes are SVG stretched to the width; the words are HTML, so they never stretch. */
import type { Html } from "effect/ui/html"
import {
  barHeights,
  type BarPlotOptions,
  fractionOf,
  labelSide,
  type LinePlotOptions,
  PLOT_HEIGHT
} from "../options/plot.ts"

/** A fraction of a box, for CSS. */
export const percent = (fraction: number) => `${Math.round(fraction * 1e4) / 100}%`

export const LinePlot = <M>(h: Html.H<M>, o: LinePlotOptions) => {
  const left = (x: number) => fractionOf(x, o.x.from, o.x.to)
  const top = (y: number) => 1 - fractionOf(y, o.y.from, o.y.to)
  const path = o.points.map(({ x, y }, i) => `${i === 0 ? "M" : "L"}${left(x) * 100} ${top(y) * 100}`).join("")
  return h.div
    .class("p-plot")
    .attrs({ role: "img", "aria-label": o.label, "data-now": o.now === undefined ? undefined : "" })
    .children(
      h.div
        .class("p-plot-area")
        .style({ height: `${o.height ?? PLOT_HEIGHT}px` })
        .children(
          o.target !== undefined && h.span.class("p-plot-target").style({ top: percent(top(o.target.at)) }),
          o.now !== undefined &&
            h.span
              .class("p-plot-now")
              .attr("data-side", labelSide(left(o.now.at)))
              .style({ left: percent(left(o.now.at)) })
              .children(h.span.children(o.now.label)),
          h.svg
            .class("p-plot-line")
            .attrs({ viewBox: "0 0 100 100", preserveAspectRatio: "none" })
            .children(h.path.attr("d", path)),
          (o.marks ?? []).map((mark, i) =>
            h.span
              .key(`mark-${i}`)
              .class("p-plot-mark")
              .attrs({ "data-form": mark.form, "data-attention": mark.attention === true ? "" : undefined })
              .style({ left: percent(left(mark.x)), top: percent(top(mark.y)) })
          )
        ),
      o.target !== undefined &&
        h.div.class("p-plot-side").children(h.span.style({ top: percent(top(o.target.at)) }).children(o.target.label)),
      o.ticks !== undefined &&
        h.div.class("p-plot-ticks").children(
          o.ticks.map(({ at, label }, i) =>
            h.span
              .key(`${i}:${label}`)
              .attr("data-side", labelSide(left(at)))
              .style({ left: percent(left(at)) })
              .children(label)
          )
        )
    )
}

/** Each bar is a button when the page can say more about it. */
export const BarPlot = <M>(h: Html.H<M>, o: BarPlotOptions<M>) => {
  const { onPick } = o
  const heights = barHeights(o.bars)
  return h.ul
    .class("p-bars")
    .attr("aria-label", o.label)
    .style({ "--height": `${o.height ?? PLOT_HEIGHT}px` })
    .children(
      o.bars.map((bar, i) => {
        const inside = [
          h.span
            .key("area")
            .class("p-bar-area")
            .children(h.span.class("p-bar-fill").style({ height: percent(heights[i] ?? 0) })),
          h.span
            .key("tick")
            .class("p-bar-tick")
            .children(bar.tick ?? "")
        ]
        const state = { "data-current": bar.current === true ? "" : undefined }
        return h.li.key(bar.key).children(
          onPick === undefined
            ? h.span
                .class("p-bar")
                .attrs({ ...state, role: "img", "aria-label": bar.words })
                .children(inside)
            : h.button
                .class("p-bar")
                .attrs({ ...state, type: "button", "aria-label": bar.words })
                .attr("aria-pressed", bar.key === o.picked ? "true" : "false")
                .on("click", onPick(bar.key))
                .children(inside)
        )
      })
    )
}
