/**
 * Entity-relationship diagram, part 3 of 4: the diagram type, the model Schema with the Schema-free `drawable`
 * attached. A page that only draws imports `draw.ts` instead.
 *
 * ```ts
 * import { ErDiagram } from "effect-diagram/types/er"
 * const model = { entities: [{ id: "Customer" }, { id: "Order" }], relationships: [{ from: "Customer", to: "Order", fromCardinality: "only-one", toCardinality: "zero-or-more" }] }
 * const { scene } = yield* Diagram.draw(ErDiagram, model)
 * ```
 *
 * @since 1.0.0
 */
import * as Diagram from "@effect-diagram/core/Diagram";
export * from "./model.js";
export type { ErDiagram as Model_ } from "./model.js";
export declare const ErDiagram: Diagram.Diagram<import( "./model.js").ErDiagram, unknown>;
