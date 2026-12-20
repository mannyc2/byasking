import type { Native } from "@effect/ui-native"
import { LinePlot, ScreenReaderOnly, Stack, Text } from "@tutor/design-system/native"
import {
  RETENTION_SPARK_EMPTY,
  type RetentionCurveOptions,
  retentionNumbers,
  retentionPlot,
  retentionSummary
} from "./retention-curve.logic.ts"

/**
 * The chance of recall over time, against the level the reviews keep it above. The sentence says what it means;
 * the line only shows its shape. A spark keeps its words for VoiceOver.
 */
export const RetentionCurve = <M>(h: Native.Tags<M>, o: RetentionCurveOptions) => {
  const plot = retentionPlot(o)
  const spark = o.size === "spark"
  return Stack(h, { gap: spark ? 0 : 3 })
    .style(spark ? { width: 160 } : { width: "100%", maxWidth: 560 })
    .children(
      spark && plot === undefined && Text(h, { role: "small", tone: "muted" }).children(RETENTION_SPARK_EMPTY),
      spark
        ? plot !== undefined && ScreenReaderOnly(h).children(retentionSummary(o))
        : Text(h, { tone: plot === undefined ? "quiet" : "default" }).children(retentionSummary(o)),
      plot !== undefined && LinePlot(h, plot),
      plot !== undefined && ScreenReaderOnly(h).children(retentionNumbers(o))
    )
}
