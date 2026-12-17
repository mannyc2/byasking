/**
 * Quadrant chart, part 3 of 4: the diagram type, the model Schema with the Schema-free `drawable` attached. A CSV
 * table reads as its points by header (`label`, `x`, `y` and the style columns), as `Data.csv` maps the first
 * collection.
 *
 * ```ts
 * import { QuadrantChart } from "effect-diagram/types/quadrant"
 * const model = { quadrants: { topLeft: "Quick wins" }, points: [{ label: "Docs", x: 0.2, y: 0.8 }] }
 * const { scene } = yield* Diagram.draw(QuadrantChart, model) // with Text.layerBuiltin, or your own TextMetrics
 * ```
 *
 * @since 1.0.0
 */
import * as Diagram from "@effect-diagram/core/Diagram";
export * from "./model.js";
export type { QuadrantChart as Model_ } from "./model.js";
export declare const QuadrantChart: Diagram.Diagram<import( "./model.js").QuadrantChart, unknown>;
