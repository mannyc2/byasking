/**
 * Tree view, part 2 of 4: the drawing, Schema-free. An entry a row, indented under its directory by the tree
 * engine's outline, with a guide from each directory down to its entries; directories bold, an entry of class
 * `highlight` on the accent's tint with its outline and guide in the accent, notes muted in a column after the names,
 * wrapped in the room. Icons are kept, not drawn (an `omitted` note says so). One form, `rows`; a model's `layout`
 * may turn it (LR draws a tidy tree).
 *
 * @since 1.0.0
 */
import type * as Diagram from "@effect-diagram/core/Diagram";
import type * as Fit from "@effect-diagram/core/Fit";
import * as Layout from "@effect-diagram/layout/Layout";
import type { TreeView } from "./model.js";
/** Alt text: the counts, then the tree as an indented list. */
export declare const describe: (model: TreeView) => string;
export declare const drawing: Diagram.Drawing<TreeView>;
/** One form: rows, already tight, laid out once. */
export declare const forms: ReadonlyArray<Fit.Form<TreeView>>;
/** The tree engine first (the default), then layered and manual, for a model that names one. */
export declare const engines: ReadonlyArray<Layout.Engine>;
export declare const drawable: Diagram.Drawable<TreeView>;
