/**
 * Sequence, the layout: participants are lines across, steps are rows down, and one `Track.solve` places both, so
 * `Order`, `Size` and `Gap` rules work here as in every track type; `Nudge` moves a column, a message's words or a
 * note after placement. Plain; type-only model imports.
 *
 * Each label is measured once. Across, a head sits on its lifeline, a message's words need room between its two
 * lifelines, a note sits beside, over or across, and a block reaches past its outer lifelines. Down, each step is a
 * row as tall as it needs; a block opens and closes with rows of its own, a branch draws its divider in a row.
 *
 * Two modes. `wide` keeps every label on one line (unless it asks to wrap) and stops at its content's width; on the
 * tight rung (`layout.spacing` set) the lifelines close up to what the words need. `narrow` spreads the lifelines
 * over the room, wraps heads to their share of it, and sets each message's words over its arrow, wrapped, from the
 * sender where the room allows: the lifelines no longer have to make room for words.
 */
import type * as Diagram from "@effect-diagram/core/Diagram";
import type { Sequence } from "./model.js";
import { type Mode, type Plan } from "./plan.js";
/**
 * Lays out a sequence in one mode. Total: references to nothing are skipped and reported. Narrow lays out twice when
 * it must: words that would start left of where their message starts are wrapped to the room from there.
 */
export declare const layout: (model: Sequence, context: Diagram.DrawEnv, mode: Mode) => Plan;
