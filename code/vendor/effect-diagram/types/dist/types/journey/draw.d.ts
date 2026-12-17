/**
 * Journey, the plain drawing and its forms. Type-only imports of the model: no Schema here.
 *
 * Tasks are tracks: a line per task, solved by `Track.solve` with the author's rules as written (targets named by
 * task and section ids or selectors), so `Order` sorts tasks, `Gap` and `Size` widen them and `Nudge` moves them;
 * the rest come back `unhonored`. A task is a card with its actors under its name, all cards one width (the widest
 * words, from 8 em to the look's label wrap); its score is a chip on a band of five steps, the chips joined by the
 * journey's line.
 * The look's rules paint each part's shape, lines and words (the kit's `styled`); what one sets that no mark takes,
 * a text field, shape, line end or icon, comes back `unhonored`.
 *
 * Forms, widest first; each fills only what the author left unset:
 * - `wide` (`direction: LR`): tasks across under their sections, the band under them, higher for a better score.
 * - `narrow` (`direction: TB`): tasks down, a section's name across the row before its tasks, the band at the
 *   right, further right for a better score.
 *
 * A section outlines itself and its tasks in a categorical colour; a chip is ringed in the accent from 4 up and in
 * danger from 2 down.
 *
 * @since 1.0.0
 */
import type * as Diagram from "@effect-diagram/core/Diagram";
import type * as Fit from "@effect-diagram/core/Fit";
import type * as Layout from "@effect-diagram/layout/Layout";
import type { Journey } from "./model.js";
export declare const drawing: Diagram.Drawing<Journey>;
/** Alt text: the title, the counts, the scores and the actors. */
export declare const describe: (model: Journey) => string;
/** Across, then down; neither has anything to tighten. */
export declare const forms: ReadonlyArray<Fit.Form<Journey>>;
/** None: a journey lays out on tracks. */
export declare const engines: ReadonlyArray<Layout.Engine>;
/** The Schema-free members, the lint with them: `Diagram.draw(drawable)` draws with them. */
export declare const drawable: Diagram.Drawable<Journey>;
