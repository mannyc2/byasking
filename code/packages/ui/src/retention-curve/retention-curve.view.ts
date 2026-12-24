import type { ScreenKit } from "../kit/kit.ts"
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
export const RetentionCurve = <M>(Ui: ScreenKit<M>, o: RetentionCurveOptions) => {
  const plot = retentionPlot(o)
  const spark = o.size === "spark"
  const root = Ui.look(Ui.Stack({ gap: spark ? 0 : 3 }), {
    web: "c-retention",
    attrs: { "data-size": spark ? "spark" : "full" },
    native: spark ? { width: 160 } : { width: "100%", maxWidth: 560 }
  })
  return root.children(
    spark && plot === undefined && Ui.Span({ role: "small", tone: "muted" }).children(RETENTION_SPARK_EMPTY),
    spark
      ? plot !== undefined && Ui.ScreenReaderOnly().children(retentionSummary(o))
      : Ui.Text({ tone: plot === undefined ? "quiet" : "default" }).children(retentionSummary(o)),
    plot !== undefined && Ui.LinePlot(plot),
    plot !== undefined && Ui.ScreenReaderOnly().children(retentionNumbers(o))
  )
}
