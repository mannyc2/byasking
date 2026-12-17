/**
 * Quadrant chart, its drag: a point moves in x and y inside `[0, 1]` with `0.05` keyboard steps, rendered to 1e-9 for
 * smooth slopes and rounded to thousandths on drop.
 *
 * @since 1.0.0
 */
import type * as Diagram from "@effect-diagram/core/Diagram";
import type { QuadrantChart } from "./model.js";
/** The point's own drag (`Diagram.Options.drag`); any other part's, the generated ones. */
export declare const drag: Diagram.Override<QuadrantChart>;
