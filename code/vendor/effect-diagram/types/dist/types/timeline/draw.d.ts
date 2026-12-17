/**
 * Timeline, the plain drawing and its forms. Type-only imports of the model: no Schema here.
 *
 * Periods are tracks: a line per period, solved by `Track.solve` with the author's rules as written (targets named
 * by period and section ids or selectors), so `Order` sorts periods, `Gap` and `Size` widen them and `Nudge` moves
 * them; the rest come back `unhonored`. Periods and events are boxes of one width: the widest words, between 10 em
 * and the look's label wrap, so a long event wraps instead of widening its period.
 * The look's rules paint each part's shape, lines and words (the kit's `styled`); what one sets that no mark takes,
 * a text field, shape, line end or icon, comes back `unhonored`.
 *
 * Forms, widest first; each fills only what the author left unset:
 * - `wide` (`direction: LR`): periods across under their sections, the arrow of time under them and each period's
 *   events stacked below, as Mermaid draws it.
 * - `narrow` (`direction: TB`): periods down, a section's name across the row before its periods, and each period's
 *   events at its right, past the arrow.
 *
 * A section outlines itself and its periods in a categorical colour; without sections each period takes its own.
 *
 * @since 1.0.0
 */
import type * as Diagram from "@effect-diagram/core/Diagram";
import type * as Fit from "@effect-diagram/core/Fit";
import type * as Layout from "@effect-diagram/layout/Layout";
import type { Timeline } from "./model.js";
export declare const drawing: Diagram.Drawing<Timeline>;
/** Alt text: the title, the counts, the first and last periods. */
export declare const describe: (model: Timeline) => string;
/** Across, then down; neither has anything to tighten. */
export declare const forms: ReadonlyArray<Fit.Form<Timeline>>;
/** None: a timeline lays out on tracks. */
export declare const engines: ReadonlyArray<Layout.Engine>;
/** The Schema-free members, the lint with them: `Diagram.draw(drawable)` draws with them. */
export declare const drawable: Diagram.Drawable<Timeline>;
