/**
 * XY chart, part 3 of 4: the diagram type, the model Schema with the Schema-free `drawable` attached, and how a CSV
 * table reads (`Data.csv`): the first column names the rows (its header titles the axis of categories); every other
 * column is a series of bars titled by its header, or a line when the header starts `line:`; an empty cell is a gap.
 * A cell that is not a number stays text, so the Schema reports it at its row and series.
 *
 * ```ts
 * import { XyChart } from "effect-diagram/types/xychart"
 * const model = { series: [{ kind: "bar" }], rows: [{ label: "jan", values: [5] }, { label: "feb", values: [7] }] }
 * const { scene } = yield* Diagram.draw(XyChart, model) // with Text.layerBuiltin, or your own TextMetrics
 * ```
 *
 * @since 1.0.0
 */
import * as Diagram from "@effect-diagram/core/Diagram";
import * as Chart from "@effect-diagram/core/kit/Chart";
import { type XyChart as Chart_ } from "./model.js";
export * from "./model.js";
export type { XyChart as Model_ } from "./model.js";
export declare const XyChart: Diagram.Diagram<Chart_, unknown>;
/**
 * Sibling charts on shared scales, as Vega-Lite's `resolve` puts charts side by side: every chart's value axis set to
 * the union of theirs, on round numbers, and every numeric category axis to the union of those, so the charts read
 * against one another; an axis `"independent"` keeps each chart's own. Charts by category name keep their categories.
 */
export declare const resolve: (charts: ReadonlyArray<Chart_>, options?: Chart.Resolve) => ReadonlyArray<Chart_>;
