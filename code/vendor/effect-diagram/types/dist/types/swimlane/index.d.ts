/**
 * Swimlane, part 3 of 4: the diagram type, the model Schema with the Schema-free `drawable` attached.
 *
 * ```ts
 * import { Swimlane } from "effect-diagram/types/swimlane"
 * const model = {
 *   nodes: [{ id: "pay", group: "buyer" }, { id: "ship", group: "store" }],
 *   edges: [{ from: "pay", to: "ship" }],
 *   groups: [{ id: "buyer", label: "Buyer" }, { id: "store", label: "Store" }]
 * }
 * const { scene } = yield* Diagram.draw(Swimlane, model) // with Text.layerBuiltin, or your own TextMetrics
 * ```
 *
 * @since 1.0.0
 */
import * as Diagram from "@effect-diagram/core/Diagram";
export * from "./model.js";
export type { Swimlane as Model_ } from "./model.js";
export declare const Swimlane: Diagram.Diagram<import( "./model.js").Swimlane, unknown>;
