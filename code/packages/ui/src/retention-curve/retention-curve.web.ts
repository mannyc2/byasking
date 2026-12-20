import { LinePlot, ScreenReaderOnly, Span, Stack, Text } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import {
  RETENTION_SPARK_EMPTY,
  type RetentionCurveOptions,
  retentionNumbers,
  retentionPlot,
  retentionSummary
} from "./retention-curve.logic.ts"

/**
 * The chance of recall over time, against the level the reviews keep it above. The sentence says what it means;
 * the line only shows its shape. A spark keeps its words for screen readers.
 */
export const RetentionCurve = <M>(h: Html.H<M>, o: RetentionCurveOptions) => {
  const plot = retentionPlot(o)
  const spark = o.size === "spark"
  return Stack(h, { gap: spark ? 0 : 3 })
    .class("c-retention")
    .attr("data-size", spark ? "spark" : "full")
    .children(
      spark && plot === undefined && Span(h, { role: "small", tone: "muted" }).children(RETENTION_SPARK_EMPTY),
      spark
        ? plot !== undefined && ScreenReaderOnly(h).children(retentionSummary(o))
        : Text(h, { tone: plot === undefined ? "quiet" : "default" }).children(retentionSummary(o)),
      plot !== undefined && LinePlot(h, plot),
      plot !== undefined && ScreenReaderOnly(h).children(retentionNumbers(o))
    )
}
