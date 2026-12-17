/**
 * Venn diagram, part 2 of 4: the drawing and its form. Type-only imports of the model: no Schema here.
 *
 * Each set a faint circle with an area in proportion to its size, outlined in its colour; the circles placed so
 * each overlap shares about the area it states (layout.ts). Each region's words (a set's label or id, an overlap's
 * label, then its texts, smaller) at the region's roomiest point, or across the circles when others all but cover
 * it; what is wider than its region wraps between words. The largest circle is 100 px across its radius, grown (to
 * 1.6 times) until every region holds its words, and drawn no wider than the room, down to 220 px across.
 *
 * Styles, as Mermaid's: `fill`, `fill-opacity`, `stroke` and `stroke-width` on a set or an overlap (an overlap with
 * a fill is drawn over the circles), `color` and `font-weight` on its words or a text's. Rules: `Nudge` moves a
 * set's circle and words, an overlap's, or a text. One form.
 *
 * @since 1.0.0
 */
import type * as Diagram from "@effect-diagram/core/Diagram";
import type * as Fit from "@effect-diagram/core/Fit";
import type { Venn } from "./model.js";
/** Alt text: the title, the kind, each set and overlap with its size, and where each text is written. */
export declare const describe: (model: Venn) => string;
export declare const lint: ReadonlyArray<Diagram.Lint<Venn>>;
export declare const drawing: Diagram.Drawing<Venn>;
/** One form: the circles give up width to their room. */
export declare const forms: ReadonlyArray<Fit.Form<Venn>>;
/** The Schema-free members: `Diagram.draw(drawable)` draws a Venn diagram; `index.ts` builds the type from them. */
export declare const drawable: Diagram.Drawable<Venn>;
