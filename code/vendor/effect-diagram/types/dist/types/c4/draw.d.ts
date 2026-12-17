/**
 * C4 diagram, part 2 of 4: the drawing and its forms. Type-only imports of the model: no Schema here.
 *
 * An element is a card (a database a cylinder, a queue a tube) with its kind, its name, its technology in brackets
 * and its description: a person or a system in the accent, a container tinted, a component plain, an external one
 * grey. A boundary is a frame with its name, and its type in brackets. As Mermaid places them, each frame holds its
 * elements in rows (four to a row, or `elementsInRow`), then its boundaries in rows (two, or `boundariesInRow`), in
 * the order written. A relation is a line with its label and its technology; `back` runs from `to` to `from`, `both`
 * has a head at each end.
 *
 * The manual engine (the default) puts each element in its row; layered and grid lay the elements out as a graph
 * instead. Forms: `rows`, then `column`, one element and one boundary to a row, then `notes`, the column with its line
 * labels as numbered notes.
 *
 * @since 1.0.0
 */
import type * as Diagram from "@effect-diagram/core/Diagram";
import type * as Fit from "@effect-diagram/core/Fit";
import * as Layout from "@effect-diagram/layout/Layout";
import type { C4Diagram } from "./model.js";
/** Alt text: the level, the counts, and the first elements. */
export declare const describe: (model: C4Diagram) => string;
export declare const drawing: Diagram.Drawing<C4Diagram>;
export declare const forms: ReadonlyArray<Fit.Form<C4Diagram>>;
/** The manual engine first (each element in its row), then layered and grid. */
export declare const engines: ReadonlyArray<Layout.Engine>;
/** The Schema-free members: `Diagram.draw(drawable)` draws with them; `index.ts` builds the type from them. */
export declare const drawable: Diagram.Drawable<C4Diagram>;
