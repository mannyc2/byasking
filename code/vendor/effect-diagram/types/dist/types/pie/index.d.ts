/**
 * Pie, part 3 of 4: the diagram type, the model Schema with the Schema-free `drawable` attached. Checks, salvage,
 * agents and the board import it; a page that only draws imports `draw.ts` instead.
 *
 * ```ts
 * import { Pie } from "effect-diagram/types/pie"
 * const model = { slices: [{ label: "Dogs", value: 386 }, { label: "Cats", value: 85 }] }
 * const { scene } = yield* Diagram.draw(Pie, model) // with Text.layerBuiltin, or your own TextMetrics
 * ```
 *
 * @since 1.0.0
 */
import * as Diagram from "@effect-diagram/core/Diagram";
export * from "./model.js";
export type { Pie as Model_ } from "./model.js";
export declare const Pie: Diagram.Diagram<import( "./model.js").Pie, unknown>;
