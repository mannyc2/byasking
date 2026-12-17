/**
 * Pie, part 2 of 4: the drawing and its forms. Type-only imports of the model: no Schema here.
 *
 * Wedges clockwise from the top with canvas seams. Each share sits on its slice where it fits, in a colour that reads
 * on it in both schemes, else it stays in the legend (`moved-label`): a table of name, value (`showData`) and share
 * beside or below the pie. A light slice gets an edge outline along its rim (r11). Past eight slices the hues repeat,
 * so each slice is labelled outside the pie with a leader, and there is no legend.
 *
 * Rules: `Order` sorts the slices; `Size` sizes the pie (targets `pie`) or a slice (its diameter at the pie's scale);
 * `Nudge` pulls a slice out along its bisector by the nudge's length, and moves the title; `Gap` sets the room from
 * the pie to the legend or the title. Forms, widest first: `beside` (direction LR) and `below` (TB). A chart has no
 * tight variant (s4-9b).
 *
 * @since 1.0.0
 */
import type * as Diagram from "@effect-diagram/core/Diagram";
import type * as Fit from "@effect-diagram/core/Fit";
import * as Scene from "@effect-diagram/scene/Scene";
import type { Pie } from "./model.js";
/** A wedge (or a ring's segment) as a closed outline. */
export declare const wedge: (cx: number, cy: number, r: number, hole: number, from: number, to: number) => Scene.Outline;
/** Alt text: the title, the kind, the total and each slice with its share; once per model, which redraws share. */
export declare const describe: (model: Pie) => string;
export declare const lint: ReadonlyArray<Diagram.Lint<Pie>>;
/** The drawing, given as a visual (contract C1, D1's pilot): its parts bound to their keys (`D.pictured`). */
export declare const drawing: Diagram.Drawing<Pie>;
/** Widest first: the legend beside the pie, then below it (the pie's rail). */
export declare const forms: ReadonlyArray<Fit.Form<Pie>>;
/** The Schema-free members: `Diagram.draw(drawable)` draws a pie; `index.ts` builds the type from them. */
export declare const drawable: Diagram.Drawable<Pie>;
