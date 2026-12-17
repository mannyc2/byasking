/**
 * Quadrant chart, part 2 of 4: the drawing and its form. Type-only imports of the model: no Schema here.
 *
 * The plot split into four tiles a grid unit apart, each named in its middle when there are no points, else at its top,
 * or at its bottom or middle where that keeps labels and dots off the names (the fewest names moved among the
 * placements that leave the fewest names under a label or a dot); each axis's two ends written beside it, across below
 * the plot (above it when there are no points) and up in a column left of it, wrapped between words to a quarter of the
 * room; each point a dot placed by its two values, its label in the plot below, above, right or left of it or at a
 * corner, near or a line away, where it covers the fewest names and labels placed before, then the fewest dots (an
 * overlap left is said), drawn over the dots on a halo where it covers one. The chart is `width` by `height` (Mermaid's
 * 500 by 500) plus the column, and shrinks to its room keeping the plot's shape; dots shrink with it, words keep their
 * size, and no label is dropped.
 *
 * Rules: `Size` sizes the chart (targets `quadrantChart`); `Nudge` moves a point's dot and label. One form.
 *
 * @since 1.0.0
 */
import type * as Diagram from "@effect-diagram/core/Diagram";
import type * as Fit from "@effect-diagram/core/Fit";
import type { QuadrantChart } from "./model.js";
/** Mermaid's quadrant-1 to quadrant-4. */
export declare const QUADRANTS: readonly ["topRight", "topLeft", "bottomLeft", "bottomRight"];
/** Alt text: the title, the kind, the axes, the quadrants' names and each point with where it is. */
export declare const describe: (model: QuadrantChart) => string;
export declare const lint: ReadonlyArray<Diagram.Lint<QuadrantChart>>;
export declare const drawing: Diagram.Drawing<QuadrantChart>;
/** One form: the plot shrinks to its room, keeping its shape. */
export declare const forms: ReadonlyArray<Fit.Form<QuadrantChart>>;
/** The Schema-free members: `Diagram.draw(drawable)` draws a quadrant chart; `index.ts` builds the type from them. */
export declare const drawable: Diagram.Drawable<QuadrantChart>;
