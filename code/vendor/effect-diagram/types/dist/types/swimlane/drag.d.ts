/**
 * Swimlane, its drag: a line's end moved onto a lane or a group that holds no node, which the lanes' layout routes no
 * line to (a line to a lane goes to its first node), is never offered (PLACELESS).
 *
 * @since 1.0.0
 */
import type * as Diagram from "@effect-diagram/core/Diagram";
import type { Swimlane } from "./model.js";
/** A line's end moved onto a group no node is in, at any depth: the lanes route it nowhere. */
export declare const placeless: Diagram.Placeless<Swimlane>;
