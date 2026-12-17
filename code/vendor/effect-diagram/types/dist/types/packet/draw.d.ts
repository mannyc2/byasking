/**
 * Packet, part 2 of 4: the drawing, Schema-free. Two forms:
 * - `grid`: rows of `bitsPerRow` bits, a bit `bitWidth` wide (32 when absent), narrowed to the room down to 14 px. A
 *   field is a box with its label inside, wrapped to two lines at most and never in a word; a label that does not fit
 *   is written under its row (`moved-label`). The numbers of the bits a field starts and ends at are above it; one
 *   that would touch the one before it goes up a line, so none is left out.
 * - `list` (direction TB): a field a line, its label and its bits, over a bar of its row with its place in it.
 *
 * A field sits at its bits, so a packet honours no layout rule, `Nudge` included, and says each is `unhonored`.
 *
 * Portions ported from Pele 1.13.0 (src/diagrams/packet/render.ts), Copyright (c) 2026 kepano, MIT License; the
 * licence's text is in test/corpus/LICENSE-pele.
 *
 * @since 1.0.0
 */
import type * as Diagram from "@effect-diagram/core/Diagram";
import type * as Fit from "@effect-diagram/core/Fit";
import type { Packet } from "./model.js";
interface Piece {
    readonly field: number;
    readonly id: string;
    readonly start: number;
    readonly end: number;
    readonly part: number;
}
/** The fields cut at the ends of rows: each row's pieces in bit order. */
export declare const rows: (model: Packet) => ReadonlyArray<ReadonlyArray<Piece>>;
/** Alt text: the title, the count and each field with its bits. */
export declare const describe: (model: Packet) => string;
export declare const drawing: Diagram.Drawing<Packet>;
/** The grid, then a field a line where the room is narrower than the grid at 14 px a bit. */
export declare const forms: ReadonlyArray<Fit.Form<Packet>>;
/** The Schema-free members: `Diagram.draw(drawable)` draws with them; `index.ts` builds the type from them. */
export declare const drawable: Diagram.Drawable<Packet>;
export {};
