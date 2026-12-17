/**
 * Requirement diagram, part 2 of 4: the drawing and its forms. Type-only imports of the model: no Schema here.
 *
 * A requirement is a box: its kind in guillemets over its name, then a compartment of what it says, a row each: its
 * number, its text, its risk and how it is verified. An element is a box the same way, its type and document under
 * it. A relation is a line labelled with its type in guillemets: `contains` solid with a circled cross at the
 * container, the rest dotted with an arrow at the part they name.
 *
 * Forms: the graph kit's, `tall` (top to bottom, Mermaid's default), `wide`, `narrow` and `stacked`.
 * Engines: the graph kit's, layered (the default) and manual; grid when the host offers it by name
 * (`Layout.register([Layout.grid])`).
 *
 * @since 1.0.0
 */
import type * as Diagram from "@effect-diagram/core/Diagram";
import type * as Fit from "@effect-diagram/core/Fit";
import type * as Layout from "@effect-diagram/layout/Layout";
import type { RequirementDiagram } from "./model.js";
/** Alt text: the title, the counts, and the first requirements. */
export declare const describe: (model: RequirementDiagram) => string;
export declare const drawing: Diagram.Drawing<RequirementDiagram>;
/** The graph kit's forms: tall, wide, narrow and stacked. */
export declare const forms: ReadonlyArray<Fit.Form<RequirementDiagram>>;
export declare const engines: ReadonlyArray<Layout.Engine>;
export declare const drawable: Diagram.Drawable<RequirementDiagram>;
