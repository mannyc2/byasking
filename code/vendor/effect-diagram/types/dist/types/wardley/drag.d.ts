/**
 * Wardley map, its drag: the moves of a link's end the map draws no line for, which it never offers (PLACELESS): onto
 * its other end (the map draws no loop), and a part's link onto its own pipeline (drawn as the pipeline's box).
 *
 * @since 1.0.0
 */
import type * as Diagram from "@effect-diagram/core/Diagram";
import type { Wardley } from "./model.js";
/** A link's end moved onto its other end, or a part's onto its own pipeline: the map draws no line for either. */
export declare const placeless: Diagram.Placeless<Wardley>;
