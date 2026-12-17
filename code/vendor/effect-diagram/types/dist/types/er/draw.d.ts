/**
 * Entity-relationship diagram, part 2 of 4: the drawing and its forms. Type-only imports of the model: no Schema here.
 *
 * An entity is a box: its name, then a compartment of its attributes, one a row, its type, name, keys and comment set
 * in columns. A relationship ends in crow's-foot marks, the most of that end beside the entity and the least past it:
 * a bar for one, a ring for zero, a foot for many, one bar for a parent. It is solid when identifying and dashed when
 * not. Frames are nested boxes, and a relationship may end at one.
 *
 * Forms, each filling only what the author left unset: `tall` (top to bottom, Mermaid's default), `wide` (left to
 * right), `narrow` (top to bottom, line labels as numbered notes), `stacked` (one box a row in one column).
 * Engines: the graph kit's, layered (the default) and manual; grid when the host offers it by name
 * (`Layout.register([Layout.grid])`).
 *
 * @since 1.0.0
 */
import type * as Diagram from "@effect-diagram/core/Diagram";
import type * as Fit from "@effect-diagram/core/Fit";
import type * as Layout from "@effect-diagram/layout/Layout";
import type { ErDiagram } from "./model.js";
/** Alt text: the title, the counts, and the first entities. */
export declare const describe: (model: ErDiagram) => string;
export declare const drawing: Diagram.Drawing<ErDiagram>;
export declare const forms: ReadonlyArray<Fit.Form<ErDiagram>>;
export declare const engines: ReadonlyArray<Layout.Engine>;
export declare const drawable: Diagram.Drawable<ErDiagram>;
