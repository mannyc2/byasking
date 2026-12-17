/**
 * Sankey, part 2 of 4: the drawing and its form. Type-only imports of the model: no Schema here.
 *
 * Nodes in columns by their distance from a source (`alignment`), each a bar as tall as its flow, the columns settled
 * so the bands cross less (layout.ts); each link a band as thick as its flow, in its source's colour (`linkColor`:
 * the target's, or one colour), faint. A node's label (its name, and its flow unless `showValues` is false) sits
 * clear of every band and bar: the first and last columns' outside the chart, in a column of their own; another
 * beside its bar, anywhere along it, or above or below it, wherever none of that covers a band, a bar or a
 * label. One with no clear spot takes the one that covers least and the drawing says `overlap`. The chart is
 * `width` by `height` (600 by 400) and gives up width to its room; words keep their size and wrap between words
 * past half the chart, and no label is dropped.
 *
 * Rules: `Size` sizes the chart (targets `sankey`); `Nudge` moves a node's bar and label, or a band. One form.
 *
 * @since 1.0.0
 */
import type * as Diagram from "@effect-diagram/core/Diagram";
import type * as Fit from "@effect-diagram/core/Fit";
import type { Sankey } from "./model.js";
/** Alt text: the title, the kind, and each flow. */
export declare const describe: (model: Sankey) => string;
export declare const lint: ReadonlyArray<Diagram.Lint<Sankey>>;
export declare const drawing: Diagram.Drawing<Sankey>;
/** One form: the chart gives up width to its room. */
export declare const forms: ReadonlyArray<Fit.Form<Sankey>>;
/** The Schema-free members: `Diagram.draw(drawable)` draws a Sankey diagram; `index.ts` builds the type from them. */
export declare const drawable: Diagram.Drawable<Sankey>;
