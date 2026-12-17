/**
 * Ishikawa, part 3 of 4: the diagram type, the model Schema with the Schema-free `drawable` attached. Checks,
 * salvage, agents and the board import it; a page that only draws imports `draw.ts` instead.
 *
 * ```ts
 * import { Ishikawa } from "effect-diagram/types/ishikawa"
 * const model = { effect: "Late delivery", causes: [{ id: "people", label: "People" }, { id: "drivers", label: "Too few drivers", parent: "people" }] }
 * const { scene } = yield* Diagram.draw(Ishikawa, model) // with Text.layerBuiltin, or your own TextMetrics
 * ```
 *
 * @since 1.0.0
 */
import * as Diagram from "@effect-diagram/core/Diagram";
export * from "./model.js";
export type { Ishikawa as Model_ } from "./model.js";
export declare const Ishikawa: Diagram.Diagram<import( "./model.js").Ishikawa, unknown>;
