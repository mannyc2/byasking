/**
 * Kanban, the plain drawing and its forms. Type-only imports of the model: no Schema here.
 *
 * Columns are tracks: a line per column, solved by `Track.solve` with the author's rules as written (targets named
 * by column ids or selectors), so `Order` sorts columns, `Gap` and `Size` widen them and `Nudge` moves them; the
 * rest come back `unhonored`. Every column is one width, 12 em (the room's, down): a card's words wrap in it, and
 * a word wider than it is broken with a hyphen, reported `wrapped`.
 * The look's rules paint each part's shape, lines and words (the kit's `styled`); what one sets that no mark takes,
 * a text field, shape, line end or icon, comes back `unhonored`.
 *
 * Forms, widest first; each fills only what the author left unset:
 * - `wide` (`direction: LR`): columns across, each with its cards stacked under its name, on a lane.
 * - `narrow` (`direction: TB`): columns down, each lane the room's width.
 *
 * A card shows its ticket, who it is assigned to and its priority under its words, with a stripe at its left: danger
 * for a high priority, the accent for a low one.
 *
 * @since 1.0.0
 */
import type * as Diagram from "@effect-diagram/core/Diagram";
import type * as Fit from "@effect-diagram/core/Fit";
import type * as Layout from "@effect-diagram/layout/Layout";
import type { Kanban } from "./model.js";
export declare const drawing: Diagram.Drawing<Kanban>;
/** Alt text: the title, the counts, the columns with how many cards each. */
export declare const describe: (model: Kanban) => string;
/** Across, then down; neither has anything to tighten. */
export declare const forms: ReadonlyArray<Fit.Form<Kanban>>;
/** None: a board lays out on tracks. */
export declare const engines: ReadonlyArray<Layout.Engine>;
/** The Schema-free members: `Diagram.draw(drawable)` draws with them. */
export declare const drawable: Diagram.Drawable<Kanban>;
