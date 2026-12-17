/**
 * Venn diagram, part 3 of 4: the diagram type, the model Schema with the Schema-free `drawable` attached. A CSV
 * table reads as its sets by header (`id`, `label`, `size`), as `Data.csv` maps the first collection.
 *
 * ```ts
 * import { Venn } from "effect-diagram/types/venn"
 * const model = { sets: [{ id: "A" }, { id: "B" }], overlaps: [{ sets: ["A", "B"], label: "Both" }] }
 * const { scene } = yield* Diagram.draw(Venn, model) // with Text.layerBuiltin, or your own TextMetrics
 * ```
 *
 * @since 1.0.0
 */
import * as Diagram from "@effect-diagram/core/Diagram";
export * from "./model.js";
export type { Venn as Model_ } from "./model.js";
export declare const Venn: Diagram.Diagram<import( "./model.js").Venn, unknown>;
