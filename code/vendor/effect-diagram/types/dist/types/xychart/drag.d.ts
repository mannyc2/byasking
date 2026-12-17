/**
 * XY chart, its drag: on a single-series chart, varies a row's `values[0]` within `[y.min, y.max]` (or ±10³⁰⁰),
 * rendering exact values while dragging and rounding on drop. Multi-series charts keep generated drags.
 *
 * @since 1.0.0
 */
import type * as Diagram from "@effect-diagram/core/Diagram";
import type { XyChart } from "./model.js";
/** A single-series row's own drag (`Diagram.Options.drag`); any other part's, the generated ones. */
export declare const drag: Diagram.Override<XyChart>;
