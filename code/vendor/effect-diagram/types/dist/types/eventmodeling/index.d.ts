/**
 * Event modeling: the diagram type, the model Schema with the Schema-free `drawable` attached. Checks, salvage and
 * agents import it; a page that only draws imports `draw.ts`, and Mermaid text comes through `mermaid.ts`.
 *
 * ```ts
 * import { EventModeling } from "effect-diagram/types/eventmodeling"
 * const frames = [{ id: "01", kind: "ui", entity: "CartUI" }, { id: "02", kind: "command", entity: "AddItem" }]
 * const drawn = yield* Diagram.draw(EventModeling, { frames })
 * ```
 *
 * @since 1.0.0
 */
import * as Diagram from "@effect-diagram/core/Diagram";
export * from "./model.js";
export type { EventModeling as Model_ } from "./model.js";
export declare const EventModeling: Diagram.Diagram<import( "./model.js").EventModeling, unknown>;
