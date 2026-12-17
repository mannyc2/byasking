/**
 * Event modeling, the plain drawing and its forms. Type-only imports of the model: no Schema here.
 *
 * Frames are tracks in time order, a line per frame, solved by `Track.solve` with the author's rules as written
 * (targets named by frame numbers or selectors): `Order` sorts frames, `Gap` and `Size` widen them and `Nudge` moves
 * them; the rest come back `unhonored`. Each frame is a card in its lane, by its kind and namespace: UI and
 * automation, command and read model, then events, each group's own lane before one per namespace. A card shows its
 * number, kind and namespace over its name, the data it shows under it (its block's, else its own) and a stripe in
 * its kind's colour; its notes and specifications are cards under it. An arrow runs into each frame from the frames
 * it names, or from the last frame before it in another lane unless it resets; a source not before it draws none,
 * reported `omitted`, as is a data block no frame shows and a note on no frame.
 * The look's rules paint each part's shape, lines and words (the kit's `styled`); what one sets that no mark takes,
 * a text field, shape, line end or icon, comes back `unhonored`.
 *
 * Forms, widest first; each fills only what the author left unset:
 * - `wide` (`direction: LR`): time across and lanes down, named at the left, the notes in a row under them; an arrow
 *   runs along the lane it leaves and turns into the card it feeds, or the other way where a card stands in that lane.
 * - `narrow` (`direction: TB`): time down, a card per row stepped in by its lane (the steps a third of the room at
 *   most, none when that leaves them under a grid step), the lanes named over the cards; neighbours are joined
 *   straight, and other arrows run on rails at the left.
 *
 * @since 1.0.0
 */
import type * as Diagram from "@effect-diagram/core/Diagram";
import type * as Fit from "@effect-diagram/core/Fit";
import type * as Layout from "@effect-diagram/layout/Layout";
import type { EventModeling } from "./model.js";
export declare const drawing: Diagram.Drawing<EventModeling>;
/** Alt text: the title, the counts, the lanes. */
export declare const describe: (model: EventModeling) => string;
/** Across, then down; neither has anything to tighten. */
export declare const forms: ReadonlyArray<Fit.Form<EventModeling>>;
/** None: frames lay out on tracks. */
export declare const engines: ReadonlyArray<Layout.Engine>;
/** The Schema-free members: `Diagram.draw(drawable)` draws with them. */
export declare const drawable: Diagram.Drawable<EventModeling>;
