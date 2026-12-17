/**
 * Agent flow, part 3 of 4: the diagram type, the model Schema with the Schema-free `drawable` attached.
 *
 * ```ts
 * import { AgentFlow } from "effect-diagram/types/agentflow"
 * const model = {
 *   steps: [{ id: "brief", kind: "input" }, { id: "draft", flow: "writer" }, { id: "search", kind: "tool", flow: "writer" }],
 *   flows: [{ id: "writer", label: "Writer" }],
 *   lines: [{ from: "brief", to: "draft" }, { from: "draft", to: "search" }]
 * }
 * const { scene } = yield* Diagram.draw(AgentFlow, model) // with Text.layerBuiltin, or your own TextMetrics
 * ```
 *
 * @since 1.0.0
 */
import * as Diagram from "@effect-diagram/core/Diagram";
export * from "./model.js";
export type { AgentFlow as Model_ } from "./model.js";
export declare const AgentFlow: Diagram.Diagram<import( "./model.js").AgentFlow, unknown>;
