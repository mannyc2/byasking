/**
 * Cynefin, part 2 of 4: the drawing, Schema-free. Complex, complicated, chaotic and clear are the quarters of the
 * picture, tinted and split by wavy boundaries (seeded, so a model draws the same each time) and the cliff, a steep S
 * between clear and chaotic; confusion is the oval at the middle. A domain writes its name, its way of deciding and
 * its kind of practice (unless `showDescriptions` is false), then its items as boxes; confusion shows three items and
 * counts the rest (`omitted`) on a "+N more", each counted one drawn there as a box of no paint: its place, so an item
 * moved into a full confusion has one, the keys reach it and a pointer lands it there (M2). A move is an arrow bowing
 * away from the middle, its words on a pill. One form, `quarters`: in a room a quarter is at most half of it, and grows
 * taller, not wider, to keep its words off the oval.
 * Rules: `Nudge` moves an item, or a domain's or a move's words; the regions and the moves' lines, the framework's
 * geometry, stay, and every other rule is `unhonored`. The look's rules paint a region, an item, a move's line and
 * words.
 *
 * Portions ported from Pele 1.13.0 (src/diagrams/cynefin/render.ts, boundaries.ts), Copyright (c) 2026 kepano, MIT
 * License; the licence's text is in test/corpus/LICENSE-pele.
 *
 * @since 1.0.0
 */
import type * as Diagram from "@effect-diagram/core/Diagram";
import type * as Fit from "@effect-diagram/core/Fit";
import type { Cynefin } from "./model.js";
/** Alt text: each domain named with its items, then the moves. */
export declare const describe: (model: Cynefin) => string;
export declare const drawing: Diagram.Drawing<Cynefin>;
/** One form: a quarter takes at most half the room and grows taller instead, so the ladder lays it out once. */
export declare const forms: ReadonlyArray<Fit.Form<Cynefin>>;
/** The Schema-free members: `Diagram.draw(drawable)` draws with them; `index.ts` builds the type from them. */
export declare const drawable: Diagram.Drawable<Cynefin>;
