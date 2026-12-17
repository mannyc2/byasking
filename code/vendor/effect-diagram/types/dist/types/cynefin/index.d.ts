/**
 * Cynefin, part 3 of 4: the diagram type, the model Schema with the Schema-free `drawable` attached. Checks,
 * salvage, agents and the board import it; a page that only draws imports `draw.ts` instead.
 *
 * ```ts
 * import { Cynefin } from "effect-diagram/types/cynefin"
 * const model = {
 *   domains: [{ id: "complex", name: "complex" }, { id: "clear", name: "clear" }],
 *   items: [{ id: "probe", domain: "complex", text: "Run a chaos experiment" }],
 *   moves: [{ id: "codified", from: "complex", to: "clear", label: "Fix codified" }]
 * }
 * const { scene } = yield* Diagram.draw(Cynefin, model) // with Text.layerBuiltin, or your own TextMetrics
 * ```
 *
 * @since 1.0.0
 */
import * as Diagram from "@effect-diagram/core/Diagram";
export * from "./model.js";
export type { Cynefin as Model_ } from "./model.js";
export declare const Cynefin: Diagram.Diagram<import( "./model.js").Cynefin, unknown>;
