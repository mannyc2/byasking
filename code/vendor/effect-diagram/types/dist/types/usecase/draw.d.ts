/**
 * Use case diagram, part 2 of 4: the drawing and its forms. Type-only imports of the model: no Schema here.
 *
 * An actor is a figure over its label: a stick figure, a person outlined (`hollow`) or filled (`awesome`), its head
 * struck through for a business actor. A use case is an ellipse round its label, a rounded box for `rect`, struck
 * through for a business one; a stereotype goes in guillemets over the label. A boundary is a box round what it
 * holds, JSON data a box of its keys and values, a note the look's note shape joined to what it is for. An
 * association is a solid line with its ends, an include or an extend a dotted arrow labelled in guillemets, a
 * generalization a solid line to a hollow triangle.
 *
 * Forms, each filling only what the author left unset: `wide` (left to right, Mermaid's default), `tall` (top to
 * bottom), `narrow` (top to bottom, line labels as numbered notes), `stacked` (one box a row in one column).
 * Engines: the graph kit's, layered (the default) and manual; grid when the host offers it by name
 * (`Layout.register([Layout.grid])`).
 *
 * @since 1.0.0
 */
import type * as Diagram from "@effect-diagram/core/Diagram";
import type * as Fit from "@effect-diagram/core/Fit";
import type * as Layout from "@effect-diagram/layout/Layout";
import type { UseCaseDiagram } from "./model.js";
/** Alt text: the title, the counts, and the first use cases. */
export declare const describe: (model: UseCaseDiagram) => string;
export declare const drawing: Diagram.Drawing<UseCaseDiagram>;
/** The graph kit's forms, wide first: Mermaid draws a use case diagram left to right. */
export declare const forms: ReadonlyArray<Fit.Form<UseCaseDiagram>>;
export declare const engines: ReadonlyArray<Layout.Engine>;
export declare const drawable: Diagram.Drawable<UseCaseDiagram>;
