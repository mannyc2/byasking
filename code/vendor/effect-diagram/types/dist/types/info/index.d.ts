/**
 * Info, part 3 of 4: the diagram type, the model Schema with the Schema-free `drawable` attached.
 *
 * ```ts
 * import { Info } from "effect-diagram/types/info"
 * const { scene } = yield* Diagram.draw(Info, { showInfo: true }) // with Text.layerBuiltin, or your own TextMetrics
 * ```
 *
 * @since 1.0.0
 */
import * as Diagram from "@effect-diagram/core/Diagram";
export { VERSION } from "./draw.js";
export * from "./model.js";
export type { Info as Model_ } from "./model.js";
export declare const Info: Diagram.Diagram<import( "./model.js").Info, unknown>;
