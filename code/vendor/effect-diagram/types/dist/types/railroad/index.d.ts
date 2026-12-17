/**
 * Railroad, part 3 of 4: the diagram type, the model Schema with the Schema-free `drawable` attached. Checks,
 * salvage, agents and the board import it; a page that only draws imports `draw.ts` instead.
 *
 * ```ts
 * import { Railroad } from "effect-diagram/types/railroad"
 * const digit = { type: "choice", alternatives: [{ type: "terminal", value: "0" }, { type: "terminal", value: "1" }] }
 * const model = { rules: [{ id: "digit", name: "digit", definition: digit }] }
 * const { scene } = yield* Diagram.draw(Railroad, model) // with Text.layerBuiltin, or your own TextMetrics
 * ```
 *
 * @since 1.0.0
 */
import * as Diagram from "@effect-diagram/core/Diagram";
export * from "./model.js";
export type { Railroad as Model_ } from "./model.js";
export declare const Railroad: Diagram.Diagram<import( "./model.js").Railroad, unknown>;
