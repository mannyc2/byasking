/**
 * Radar, part 3 of 4: the diagram type, the model Schema with the Schema-free `drawable` attached, and how a CSV
 * table reads (`Data.csv`): the header names the axes after its first cell, and each row is a curve, its name first,
 * then a value per axis. A cell that is not a number stays text, so the Schema reports it at its curve.
 *
 * ```ts
 * import { Radar } from "effect-diagram/types/radar"
 * const model = { axes: [{ id: "speed" }, { id: "power" }, { id: "range" }], curves: [{ id: "a", values: [3, 4, 2] }] }
 * const { scene } = yield* Diagram.draw(Radar, model) // with Text.layerBuiltin, or your own TextMetrics
 * ```
 *
 * @since 1.0.0
 */
import * as Diagram from "@effect-diagram/core/Diagram";
export * from "./model.js";
export type { Radar as Model_ } from "./model.js";
export declare const Radar: Diagram.Diagram<import( "./model.js").Radar, unknown>;
