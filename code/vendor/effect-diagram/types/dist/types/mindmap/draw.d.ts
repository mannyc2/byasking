/**
 * Mind map, part 2 of 4: the drawing and its forms. Type-only imports of the model: no Schema here.
 *
 * The graph kit draws it with the tree engine: each root in the accent tint at the heading size, branches as pills,
 * leaves as their words, Mermaid's six shapes as their outlines, and a plain line from each idea to its parent.
 * `<br/>` breaks a label. Icons stay in the model and are reported `omitted`: Mermaid draws them from a font the
 * page loads. The line into node `b` belongs to `nodes/b`; a `Port` rule names it `lines/b`. Look rules see each
 * node's `depth`, 0 at a root (`where: { depth: { is: 1 } }` styles the first branches).
 *
 * Forms, widest first; each fills only what the author left unset:
 * - `two-sided`: LR, each root's branches split between its two sides by their leaves, the later half growing on
 *   the `before` side (`Port` rules on their lines, which an author's own rule on a line overrides). Its spacing
 *   is already tight, so the ladder lays it out once.
 * - `down`: TB, an indented outline, one idea a row.
 *
 * @since 1.0.0
 */
import type * as Diagram from "@effect-diagram/core/Diagram";
import type * as Fit from "@effect-diagram/core/Fit";
import * as Layout from "@effect-diagram/layout/Layout";
import type { Mindmap } from "./model.js";
/** Alt text: the title, the count, the root and its first branches. */
export declare const describe: (model: Mindmap) => string;
export declare const drawing: Diagram.Drawing<Mindmap>;
export declare const forms: ReadonlyArray<Fit.Form<Mindmap>>;
/** The tree engine first (the default), then layered and manual, for a model that names one. */
export declare const engines: ReadonlyArray<Layout.Engine>;
/** The Schema-free members: `Diagram.draw(drawable)` draws with them; `index.ts` builds the type from them. */
export declare const drawable: Diagram.Drawable<Mindmap>;
