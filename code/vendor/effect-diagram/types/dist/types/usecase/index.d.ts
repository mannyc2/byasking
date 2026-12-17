/**
 * Use case diagram, part 3 of 4: the diagram type, the model Schema with the Schema-free `drawable` attached. A page
 * that only draws imports `draw.ts` instead.
 *
 * ```ts
 * import { UseCaseDiagram } from "effect-diagram/types/usecase"
 * const model = { actors: [{ id: "Customer" }], useCases: [{ id: "pay", label: "Pay" }], relationships: [{ from: "Customer", to: "pay" }] }
 * const { scene } = yield* Diagram.draw(UseCaseDiagram, model)
 * ```
 *
 * @since 1.0.0
 */
import * as Diagram from "@effect-diagram/core/Diagram";
export * from "./model.js";
export type { UseCaseDiagram as Model_ } from "./model.js";
export declare const UseCaseDiagram: Diagram.Diagram<import( "./model.js").UseCaseDiagram, unknown>;
