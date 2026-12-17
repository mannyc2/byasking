/**
 * State diagram, part 2 of 4: the drawing and its forms. Type-only imports of the model: no Schema here.
 *
 * A state is a rounded box with its name, and its details under a rule; a start is a filled dot, an end a ringed
 * one, a choice a small rhombus, a fork or join a filled bar. A composite is a box around the states inside it, a
 * concurrent region an untitled box inside its composite. Transitions are arrows with their labels; a note is the
 * look's note shape, joined to its state by a dotted line.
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
import type { StateDiagram } from "./model.js";
/** Alt text: the title, the counts, and the first states. */
export declare const describe: (model: StateDiagram) => string;
export declare const drawing: Diagram.Drawing<StateDiagram>;
export declare const forms: ReadonlyArray<Fit.Form<StateDiagram>>;
export declare const engines: ReadonlyArray<Layout.Engine>;
export declare const drawable: Diagram.Drawable<StateDiagram>;
