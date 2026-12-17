/**
 * Treemap, part 3 of 4: the diagram type, the model Schema with the Schema-free `drawable` attached. Checks,
 * salvage, agents and the board import it; a page that only draws imports `draw.ts` instead.
 *
 * ```ts
 * import { Treemap } from "effect-diagram/types/treemap"
 * const model = { nodes: [{ id: "web" }, { id: "api", parent: "web", value: 30 }, { id: "ui", parent: "web", value: 70 }] }
 * const { scene } = yield* Diagram.draw(Treemap, model) // with Text.layerBuiltin, or your own TextMetrics
 * ```
 *
 * @since 1.0.0
 */
import * as Diagram from "@effect-diagram/core/Diagram";
export * from "./model.js";
export type { Treemap as Model_ } from "./model.js";
export declare const Treemap: Diagram.Diagram<import( "./model.js").Treemap, unknown>;
