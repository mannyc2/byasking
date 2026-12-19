import type { Html } from "effect/ui/html"
import { type MeterOptions, meterPercent, meterSteps } from "../options/meter.ts"
import { Span } from "./text.ts"

export const Meter = <M>(h: Html.H<M>, o: MeterOptions) => {
  const size = o.size ?? "inline"
  const track = h.span.class("p-meter-track").attr("aria-hidden", "true")
  return h.span
    .class("p-meter")
    .attrs({
      "data-size": size,
      role: "meter",
      "aria-label": o.label,
      "aria-valuemin": "0",
      "aria-valuemax": String(o.max),
      "aria-valuenow": String(o.value),
      "aria-valuetext": o.words
    })
    .children(
      o.steps === true
        ? track.children(
            meterSteps(o).map((step, i) =>
              h.span
                .class("p-meter-step")
                .key(`step-${i}`)
                .attr("data-filled", step.filled ? "" : undefined)
                .attr("data-target", step.target ? "" : undefined)
            )
          )
        : track.children(
            h.span
              .class("p-meter-bar")
              .style({ "--filled": `${meterPercent(o)}%` })
              .children(h.span)
          ),
      size !== "glyph" &&
        o.hideWords !== true &&
        Span(h, { role: size === "full" ? "label" : "small" })
          .attr("aria-hidden", "true")
          .children(o.words)
    )
}
