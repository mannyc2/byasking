import type { OpenTui } from "@effect/ui-opentui"
import { LinePlot, Stack, Text } from "@tutor/design-system/tui"
import {
  RETENTION_SPARK_EMPTY,
  type RetentionCurveOptions,
  retentionPlot,
  retentionSummary
} from "./retention-curve.logic.ts"

/** Columns of the small curve, in a row of a list. */
const SPARK = 20

/** The chance of recall over time, in braille. The sentence says what it means; the line only shows its shape. */
export const RetentionCurve = <M>(h: OpenTui.Tags<M>, o: RetentionCurveOptions) => {
  const plot = retentionPlot(o)
  if (o.size === "spark") {
    return plot === undefined
      ? Text(h, { tone: "muted" }).children(RETENTION_SPARK_EMPTY)
      : LinePlot(h, { ...plot, columns: SPARK }).attr("aria-label", retentionSummary(o))
  }
  return Stack(h, { gap: 3 }).children(
    Text(h, { tone: plot === undefined ? "quiet" : "default" }).children(retentionSummary(o)),
    plot !== undefined && LinePlot(h, plot)
  )
}
