/**
 * Block diagram, part 3 of 4: the diagram type, the model Schema with the Schema-free `drawable` attached. A page
 * that only draws imports `draw.ts` instead.
 *
 * ```ts
 * import { BlockDiagram } from "effect-diagram/types/block"
 * const model = {
 *   columns: 3,
 *   blocks: [{ id: "a", label: "Web" }, { kind: "space" }, { id: "b", label: "Database", shape: "cylinder" }],
 *   edges: [{ from: "a", to: "b" }]
 * }
 * const { scene } = yield* Diagram.draw(BlockDiagram, model)
 * ```
 *
 * @since 1.0.0
 */
import * as Diagram from "@effect-diagram/core/Diagram";
export * from "./model.js";
export type { BlockDiagram as Model_ } from "./model.js";
export declare const BlockDiagram: Diagram.Diagram<import( "./model.js").BlockDiagram, unknown>;
