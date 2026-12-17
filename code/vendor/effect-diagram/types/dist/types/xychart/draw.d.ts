/**
 * XY chart, part 2 of 4: the drawing, its checks and forms. Type-only imports of the model: no Schema here.
 *
 * Bars in the accent first, lines only in colours that pass 3:1 on the canvas, light fills outlined, grid lines
 * that identify nothing, values and point labels on canvas halos where they cross grid lines, and a legend that
 * wraps. A line over bars runs on a canvas casing. Forms, widest first: `columns` (the chart as written), `compact`
 * (a line per category, label and value on it) and `rows` (a label row above each bar); a chart has no tight
 * variant (s4-9b).
 *
 * @since 1.0.0
 */
import type * as Diagram from "@effect-diagram/core/Diagram";
import type * as Fit from "@effect-diagram/core/Fit";
import type { XyChart } from "./model.js";
export declare const lint: ReadonlyArray<Diagram.Lint<XyChart>>;
/** Alt text: the title, the series by kind, the first categories and the value axis. */
export declare const describe: (model: XyChart) => string;
export declare const drawing: Diagram.Drawing<XyChart>;
/** Widest first: the chart as written, then a line per category, then the rail: a label row above each bar (r11). */
export declare const forms: ReadonlyArray<Fit.Form<XyChart>>;
/** The Schema-free members: `Diagram.draw(drawable)` draws an XY chart; `index.ts` builds the type from them. */
export declare const drawable: Diagram.Drawable<XyChart>;
