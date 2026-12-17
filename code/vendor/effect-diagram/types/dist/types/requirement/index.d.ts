/**
 * Requirement diagram, part 3 of 4: the diagram type, the model Schema with the Schema-free `drawable` attached. A
 * page that only draws imports `draw.ts` instead.
 *
 * ```ts
 * import { RequirementDiagram } from "effect-diagram/types/requirement"
 * const model = { requirements: [{ id: "pay", text: "Orders are paid online" }], elements: [{ id: "shop" }], relations: [{ from: "shop", to: "pay", type: "satisfies" }] }
 * const { scene } = yield* Diagram.draw(RequirementDiagram, model)
 * ```
 *
 * @since 1.0.0
 */
import * as Diagram from "@effect-diagram/core/Diagram";
export * from "./model.js";
export type { RequirementDiagram as Model_ } from "./model.js";
export declare const RequirementDiagram: Diagram.Diagram<import( "./model.js").RequirementDiagram, unknown>;
