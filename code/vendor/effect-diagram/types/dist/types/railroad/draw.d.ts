/**
 * Railroad, part 2 of 4: the drawing, Schema-free. Each rule is its name over its track, from a start to an end: a
 * terminal is a pill in mono, a nonterminal a box, a special a dashed box in italics; a sequence runs side by side, a
 * choice stacks its alternatives under the first, an optional has a bypass over it, a repetition a loop back under it
 * (and a bypass when it may be skipped), a count other than one or more written under the loop. One form, `tracks`:
 * in a room, a sequence wider than it — at a rule's top level or inside a choice, optional or repetition — breaks into
 * rows joined by a line back, and words wrap in their boxes, never in a word. The track is the grammar, so a railroad
 * honours no layout rule, `Nudge` included, and says each is `unhonored`.
 *
 * Portions ported from Pele 1.13.0 (src/diagrams/railroad/render.ts), Copyright (c) 2026 kepano, MIT License; the
 * licence's text is in test/corpus/LICENSE-pele.
 *
 * @since 1.0.0
 */
import type * as Diagram from "@effect-diagram/core/Diagram";
import type * as Fit from "@effect-diagram/core/Fit";
import type { Railroad } from "./model.js";
/** Alt text: the title, the count, then each rule as text. */
export declare const describe: (model: Railroad) => string;
export declare const drawing: Diagram.Drawing<Railroad>;
/** One form: a rule's sequence wider than the room breaks into rows, so the ladder lays it out once. */
export declare const forms: ReadonlyArray<Fit.Form<Railroad>>;
/** The Schema-free members: `Diagram.draw(drawable)` draws with them; `index.ts` builds the type from them. */
export declare const drawable: Diagram.Drawable<Railroad>;
