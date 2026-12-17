/**
 * State diagram, part 3 of 4: the diagram type, the model Schema with the Schema-free `drawable` attached. A page
 * that only draws imports `draw.ts` instead.
 *
 * ```ts
 * import { StateDiagram } from "effect-diagram/types/state"
 * const model = { states: [{ id: "start", kind: "start" }, { id: "Idle" }], transitions: [{ from: "start", to: "Idle" }] }
 * const { scene } = yield* Diagram.draw(StateDiagram, model)
 * ```
 *
 * @since 1.0.0
 */
import * as Diagram from "@effect-diagram/core/Diagram";
export * from "./model.js";
export type { StateDiagram as Model_ } from "./model.js";
export declare const StateDiagram: Diagram.Diagram<import( "./model.js").StateDiagram, unknown>;
