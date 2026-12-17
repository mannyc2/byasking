/**
 * Class diagram, part 2 of 4: the drawing and its forms. Type-only imports of the model: no Schema here.
 *
 * A class is a box: its annotations in guillemets and its name (generics as `<T>`), then a compartment of
 * attributes and one of methods (a member with `(` is a method). A lollipop is an open ring with its name under
 * it. Relations end in the class's own marks, hollow triangles and diamonds and a filled diamond, beside the look's
 * arrow, with their counts beside the ends. Namespaces are nested boxes; a note is the look's note shape, joined to
 * its class by a dotted line.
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
import type { ClassDiagram } from "./model.js";
/** Alt text: the title, the counts, and the first classes. */
export declare const describe: (model: ClassDiagram) => string;
export declare const drawing: Diagram.Drawing<ClassDiagram>;
export declare const forms: ReadonlyArray<Fit.Form<ClassDiagram>>;
export declare const engines: ReadonlyArray<Layout.Engine>;
export declare const drawable: Diagram.Drawable<ClassDiagram>;
