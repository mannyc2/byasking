/**
 * Wardley map, part 3 of 4: the diagram type, the model Schema with the Schema-free `drawable` attached. Checks,
 * salvage, agents and the board import it; a page that only draws imports `draw.ts` instead.
 *
 * ```ts
 * import { Wardley } from "effect-diagram/types/wardley"
 * const model = {
 *   nodes: [{ id: "tea", label: "Cup of tea", visibility: 80, evolution: 70 }, { id: "water", visibility: 50, evolution: 85 }],
 *   links: [{ from: "tea", to: "water" }]
 * }
 * const { scene } = yield* Diagram.draw(Wardley, model) // with Text.layerBuiltin, or your own TextMetrics
 * ```
 *
 * @since 1.0.0
 */
import * as Diagram from "@effect-diagram/core/Diagram";
export * from "./model.js";
export type { Wardley as Model_ } from "./model.js";
export declare const Wardley: Diagram.Diagram<import( "./model.js").Wardley, unknown>;
