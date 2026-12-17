/**
 * Sankey, part 3 of 4: the diagram type, the model Schema with the Schema-free `drawable` attached, and how a CSV
 * table reads (`Data.csv`): a row per flow, its source, its target and its value (the header is any), the nodes
 * named in the order the rows first use them. A value that is not a number stays text, so the Schema reports it.
 *
 * ```ts
 * import { Sankey } from "effect-diagram/types/sankey"
 * const model = { nodes: [{ name: "Coal" }, { name: "Power" }], links: [{ source: "Coal", target: "Power", value: 5 }] }
 * const { scene } = yield* Diagram.draw(Sankey, model) // with Text.layerBuiltin, or your own TextMetrics
 * ```
 *
 * @since 1.0.0
 */
import * as Diagram from "@effect-diagram/core/Diagram";
export * from "./model.js";
export type { Sankey as Model_ } from "./model.js";
export declare const Sankey: Diagram.Diagram<import( "./model.js").Sankey, unknown>;
