/**
 * Sequence, part 2 of 4: the plain drawing and its forms. Type-only imports of the model: no Schema here.
 * `drawable` is what `Diagram.draw` takes, so a page that draws typed models imports this module and the model's
 * type, and never loads Schema.
 *
 * The look is r11's: heads are surface cards with a 1 px border (figures for actors, boundaries, controls and
 * entities; a drum for a database, a stack for collections, a drum on its side for a queue), lifelines 1.5 px in
 * the border colour, requests 1.5 px edges with words at 500, replies dashed with words at 400, blocks as tinted
 * bands with a filled tag, branches as dashed dividers with an outlined tag, notes as subtle cards. Words never
 * strike through a line: a lifeline or an activation bar they cross is drawn in pieces around them.
 * The look's rules paint each part's shape, lines and words (the kit's `styled`); what one sets that no mark takes,
 * a text field, shape, line end or icon, comes back `unhonored`.
 *
 * Forms, widest first; each fills only what the author left unset:
 * - `wide`: lanes at their content's width, every label on one line unless it asks to wrap; tightened, the lanes
 *   close up to their words.
 * - `narrow`: lanes spread over the room, heads wrapped to their share, each message's words set over its arrow
 *   from where it starts, wrapped to the room (each wrapped label is reported `wrapped`).
 * - `list`: the rail, a message list: who sends to whom over each message's words, blocks as indented bands.
 *
 * Sequence lays out on tracks (`Track.solve`), not a graph engine, so `engines` is empty; `layout.engine` names the
 * arrangement, `lanes` or `list`.
 *
 * @since 1.0.0
 */
import type * as Diagram from "@effect-diagram/core/Diagram";
import type * as Fit from "@effect-diagram/core/Fit";
import * as Layout from "@effect-diagram/layout/Layout";
import type { Sequence } from "./model.js";
/** Alt text: the title, who takes part, how many messages and blocks, and the first messages, by name. */
export declare const describe: (model: Sequence) => string;
/** The drawing, given as a visual (contract C1, D1's pilot): its parts bound to their keys (`D.pictured`). */
export declare const drawing: Diagram.Drawing<Sequence>;
/** Wide, then narrow, then the list; the narrow form and the list have nothing to tighten. */
export declare const forms: ReadonlyArray<Fit.Form<Sequence>>;
/** None: sequence lays out on tracks; `layout.engine` picks `lanes` or `list`. */
export declare const engines: ReadonlyArray<Layout.Engine>;
/** The Schema-free members: `Diagram.draw(drawable)` draws with them; `index.ts` builds the type from them. */
export declare const drawable: Diagram.Drawable<Sequence>;
