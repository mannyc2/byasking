/**
 * Mind map, part 3 of 4: the diagram type, the model Schema with the Schema-free `drawable` attached. Checks,
 * salvage, agents and the board import it; a page that only draws imports `draw.ts` instead.
 *
 * ```ts
 * import { Mindmap } from "effect-diagram/types/mindmap"
 * const model = { nodes: [{ id: "plan" }, { id: "people", parent: "plan" }, { id: "budget", parent: "plan" }] }
 * const { scene } = yield* Diagram.draw(Mindmap, model) // with Text.layerBuiltin, or your own TextMetrics
 * ```
 *
 * @since 1.0.0
 */
import * as Diagram from "@effect-diagram/core/Diagram";
export * from "./model.js";
export type { Mindmap as Model_ } from "./model.js";
export declare const Mindmap: Diagram.Diagram<import( "./model.js").Mindmap, unknown>;
