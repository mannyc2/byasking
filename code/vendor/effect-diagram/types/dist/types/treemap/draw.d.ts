/**
 * Treemap, part 2 of 4: the drawing, Schema-free. Squarified (Bruls, Huizing and van Wijk): each node a box whose
 * area is its share of its section, largest first; a section headed by its name and value, its nodes inside; a leaf
 * with its name and value centred, wrapped to its box, shrunk to the caption size and then cut. Each top-level
 * branch takes a categorical colour as a wash the look's text keeps 4.5:1 on; a class's own fill is drawn as given.
 * A node with no area (a value of 0, an empty section, a box under a pixel) and a name with no room are said
 * `omitted`, a name cut short `overflow`. The chart fills its width (the model's, 640 when absent, never wider than
 * its room) and its height (400 when absent). Its cells tile the room by value, so it honours no layout rule, `Nudge`
 * included, and says each is `unhonored`.
 *
 * Two layouts, as forms: `squarified` (the default) and `ordered`, asked for by name (`engine: "ordered"`, or
 * `forms: ["ordered"]`): slice and dice in the model's order, each section one strip of its nodes along its longer
 * side, each as long as its share. Squarified boxes are squarer; ordered ones keep their places when a node comes or
 * goes (the rest only slide along their strip), which a story stepping through edits wants.
 *
 * Portions ported from Pele 1.13.0 (src/diagrams/treemap/format.ts), Copyright (c) 2026 kepano, MIT License; the
 * licence's text is in test/corpus/LICENSE-pele.
 *
 * @since 1.0.0
 */
import type * as Diagram from "@effect-diagram/core/Diagram";
import type * as Fit from "@effect-diagram/core/Fit";
import type { Treemap } from "./model.js";
/** Alt text: the leaves and the total, then the tree as an indented list, each node with its value and share. */
export declare const describe: (model: Treemap) => string;
export declare const drawing: Diagram.Drawing<Treemap>;
/**
 * Two forms, each filling the width and height, laid out once: `squarified`, which always fits and so is drawn unless
 * the author asks for `ordered` (slice and dice in the model's order) by its name or its engine's.
 */
export declare const forms: ReadonlyArray<Fit.Form<Treemap>>;
export declare const drawable: Diagram.Drawable<Treemap>;
