/**
 * Class diagram, part 3 of 4: the diagram type, the model Schema with the Schema-free `drawable` attached. A page
 * that only draws imports `draw.ts` instead.
 *
 * ```ts
 * import { ClassDiagram } from "effect-diagram/types/class"
 * const model = { classes: [{ id: "Animal" }, { id: "Duck" }], relations: [{ from: "Animal", to: "Duck", tail: "triangle" }] }
 * const { scene } = yield* Diagram.draw(ClassDiagram, model)
 * ```
 *
 * @since 1.0.0
 */
import * as Diagram from "@effect-diagram/core/Diagram";
export * from "./model.js";
export type { ClassDiagram as Model_ } from "./model.js";
export declare const ClassDiagram: Diagram.Diagram<import( "./model.js").ClassDiagram, unknown>;
