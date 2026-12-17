/**
 * Wardley map, part 2 of 4: the drawing, Schema-free. The plot is the map's size less its margins (900 by 600 when
 * absent): evolution runs right across the stages (the usual four, or the model's, at its boundaries when every
 * stage has one), visibility up. A component is a dot, an anchor its words in bold, a pipeline's component a square
 * on the top edge of the box round its parts; a ring says how a component is sourced (a triangle for the market), a
 * bar beside it that it resists change. Links run between their dots, with arrowheads for their flow; a component
 * heading somewhere has a dashed arrow in the accent to a ring where it goes. A label sits up and right of its dot,
 * or in the next corner or side where it covers no line, mark or words and stays inside the axes, or where
 * `labelOffset` puts it; a link's beside its middle, on either side, or a third of the way along. Where none is
 * clear it takes the spot that covers least and the drawing says `overlap`. Notes, numbered annotations (listed under
 * the map, or where `annotationsAt` says) and the arrows of forces that speed or slow evolution sit at their places.
 * One form: where the room is narrower than the map, the plot gives up the width and its words wrap. Rules: `Nudge`
 * moves a component, a note, an annotation or a force with its words, a link's line, heads and words following its
 * ends, a pipeline's box staying round its parts; every other rule is `unhonored`.
 *
 * Portions ported from Pele 1.13.0 (src/diagrams/wardley/render.ts), Copyright (c) 2026 kepano, MIT License; the
 * licence's text is in test/corpus/LICENSE-pele.
 *
 * @since 1.0.0
 */
import type * as Diagram from "@effect-diagram/core/Diagram";
import type * as Fit from "@effect-diagram/core/Fit";
import * as Part from "@effect-diagram/doc/Part";
import type { Wardley } from "./model.js";
/** How links are keyed, as the catalog keys them: an id, else `from->to`. */
export declare const LINKS: Part.Keying;
/** Alt text: the title, the count, the anchors, then each component with where it sits. */
export declare const describe: (model: Wardley) => string;
export declare const drawing: Diagram.Drawing<Wardley>;
/** One form: the plot gives up the width the room lacks, so the ladder lays it out once. */
export declare const forms: ReadonlyArray<Fit.Form<Wardley>>;
/** The Schema-free members: `Diagram.draw(drawable)` draws with them; `index.ts` builds the type from them. */
export declare const drawable: Diagram.Drawable<Wardley>;
