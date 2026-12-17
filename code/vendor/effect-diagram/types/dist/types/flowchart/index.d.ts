/**
 * Flowchart, part 3 of 4: the diagram type, the model Schema with the Schema-free `drawable` attached. Checks,
 * salvage, agents and the board import it; a page that only draws imports `draw.ts` instead.
 *
 * ```ts
 * import { Flowchart } from "effect-diagram/types/flowchart"
 * const model = { nodes: [{ id: "a" }, { id: "b" }], edges: [{ from: "a", to: "b" }] }
 * const { scene } = yield* Diagram.draw(Flowchart, model) // with Text.layerBuiltin, or your own TextMetrics
 * ```
 *
 * @since 1.0.0
 */
import * as Diagram from "@effect-diagram/core/Diagram";
export * from "./model.js";
export type { Flowchart as Model_ } from "./model.js";
export declare const Flowchart: Diagram.Diagram<import( "./model.js").Flowchart, unknown>;
