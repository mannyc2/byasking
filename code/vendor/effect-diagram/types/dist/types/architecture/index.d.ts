/**
 * Architecture diagram, part 3 of 4: the diagram type, the model Schema with the Schema-free `drawable` attached. A
 * page that only draws imports `draw.ts` instead.
 *
 * ```ts
 * import { ArchitectureDiagram } from "effect-diagram/types/architecture"
 * const model = {
 *   services: [{ id: "db", icon: "database", label: "Database" }, { id: "api", icon: "server", label: "API" }],
 *   edges: [{ from: "db", fromSide: "left", to: "api", toSide: "right" }]
 * }
 * const { scene } = yield* Diagram.draw(ArchitectureDiagram, model)
 * ```
 *
 * @since 1.0.0
 */
import * as Diagram from "@effect-diagram/core/Diagram";
export * from "./model.js";
export type { ArchitectureDiagram as Model_ } from "./model.js";
export declare const ArchitectureDiagram: Diagram.Diagram<import( "./model.js").ArchitectureDiagram, unknown>;
