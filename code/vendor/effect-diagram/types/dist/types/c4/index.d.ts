/**
 * C4 diagram, part 3 of 4: the diagram type, the model Schema with the Schema-free `drawable` attached. A page that
 * only draws imports `draw.ts` instead.
 *
 * ```ts
 * import { C4Diagram } from "effect-diagram/types/c4"
 * const model = {
 *   elements: [
 *     { id: "customer", label: "Customer", kind: "person" },
 *     { id: "bank", label: "Internet Banking", kind: "system", boundary: "b" }
 *   ],
 *   boundaries: [{ id: "b", label: "Big Bank", kind: "enterprise" }],
 *   relations: [{ from: "customer", to: "bank", label: "Uses", technology: "HTTPS" }]
 * }
 * const { scene } = yield* Diagram.draw(C4Diagram, model)
 * ```
 *
 * @since 1.0.0
 */
import * as Diagram from "@effect-diagram/core/Diagram";
export * from "./model.js";
export type { C4Diagram as Model_ } from "./model.js";
export declare const C4Diagram: Diagram.Diagram<import( "./model.js").C4Diagram, unknown>;
