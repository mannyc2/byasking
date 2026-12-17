/**
 * Sequence, part 3 of 4: the diagram type, the model Schema with the Schema-free `drawable` attached. Checks,
 * salvage, agents and the board import it; a page that only draws imports `draw.ts`, one that reads or writes
 * Mermaid imports `mermaid.ts`.
 *
 * ```ts
 * import { Sequence } from "effect-diagram/types/sequence"
 * const model = { participants: [{ id: "a" }, { id: "b" }], steps: [{ type: "message", from: "a", to: "b", text: "Hi" }] }
 * const { scene } = yield* Diagram.draw(Sequence, model) // with Text.layerBuiltin, or your own TextMetrics
 * ```
 *
 * @since 1.0.0
 */
import * as Diagram from "@effect-diagram/core/Diagram";
export * from "./model.js";
export type { Sequence as Model_ } from "./model.js";
export declare const Sequence: Diagram.Diagram<import( "./model.js").Sequence, unknown>;
