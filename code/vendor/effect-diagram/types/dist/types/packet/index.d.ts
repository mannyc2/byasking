/**
 * Packet, part 3 of 4: the diagram type, the model Schema with the Schema-free `drawable` attached. Checks,
 * salvage, agents and the board import it; a page that only draws imports `draw.ts` instead.
 *
 * ```ts
 * import { Packet } from "effect-diagram/types/packet"
 * const model = { fields: [{ id: "src", label: "Source Port", bits: 16 }, { id: "dst", label: "Destination Port", bits: 16 }] }
 * const { scene } = yield* Diagram.draw(Packet, model) // with Text.layerBuiltin, or your own TextMetrics
 * ```
 *
 * @since 1.0.0
 */
import * as Diagram from "@effect-diagram/core/Diagram";
export * from "./model.js";
export type { Packet as Model_ } from "./model.js";
export declare const Packet: Diagram.Diagram<import( "./model.js").Packet, unknown>;
