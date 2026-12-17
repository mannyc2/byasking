/**
 * Journey: the diagram type, the model Schema with the Schema-free `drawable` attached. Checks, salvage and agents
 * import it; a page that only draws imports `draw.ts`, and Mermaid text comes through `mermaid.ts`.
 *
 * ```ts
 * import { Journey } from "effect-diagram/types/journey"
 * const drawn = yield* Diagram.draw(Journey, { tasks: [{ name: "Make tea", score: 5, actors: ["Me"] }] })
 * ```
 *
 * @since 1.0.0
 */
import * as Diagram from "@effect-diagram/core/Diagram";
export * from "./model.js";
export type { Journey as Model_ } from "./model.js";
export declare const Journey: Diagram.Diagram<import( "./model.js").Journey, unknown>;
