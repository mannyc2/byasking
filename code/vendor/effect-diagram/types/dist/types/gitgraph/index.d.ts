/**
 * GitGraph: the diagram type, the model Schema with the Schema-free `drawable` attached. Checks, salvage and agents
 * import it; a page that only draws imports `draw.ts`, and Mermaid text comes through `mermaid.ts`.
 *
 * ```ts
 * import { GitGraph } from "effect-diagram/types/gitgraph"
 * const drawn = yield* Diagram.draw(GitGraph, { branches: [{ id: "main" }], commits: [{ branch: "main" }] })
 * ```
 *
 * @since 1.0.0
 */
import * as Diagram from "@effect-diagram/core/Diagram";
export * from "./model.js";
export type { GitGraph as Model_ } from "./model.js";
export { plan } from "./plan.js";
export declare const GitGraph: Diagram.Diagram<import( "./model.js").GitGraph, unknown>;
