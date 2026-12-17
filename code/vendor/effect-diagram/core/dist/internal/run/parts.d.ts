/**
 * A drawing taken apart into a visual of its parts, which `Visual.compile` puts back together exactly.
 *
 * Each run of marks that draws one model part (`mark.part`) is a scene leaf bound to the part's key (a later run of the
 * same part to `key#2`, `key#3`, …), so `Visual.ref("nodes/a")` finds it and connectors and callouts can reach it. The
 * leaves sit on a canvas, each at its marks' whole-pixel corner, behind the drawing emptied of marks
 * (`Visual.withBackdrop`), which keeps its type, fit, layout and every other field and gives the visual its size. A run of marks no part claims (a
 * title, a legend) is a scene leaf bound to nothing. The canvas names the layout solver that placed the parts when the
 * type's engine did, so `Visual.audit` counts their marks as a solver's.
 *
 * Exact: a part's marks move to its corner and back by whole pixels, from a corner at or below each coordinate they
 * hold, so each move subtracts an integer no greater than a non-negative number and adds it back, which floating point
 * does without rounding.
 *
 * A type whose drawing is given as a visual (contract C1, D1's pilot: flowchart, sequence and pie) wraps its run in
 * `pictured`: its drawing painted in the look as `draw` paints it, taken apart so, each leaf as large as its marks
 * reach within the drawing (`"reach"`); the draw's own painting, run again over marks painted already, leaves them as
 * they are.
 */
import type * as Kernel from "@effect-diagram/doc/Kernel";
import * as Look from "@effect-diagram/scene/Look";
import * as Scene from "@effect-diagram/scene/Scene";
import * as Visual from "@effect-diagram/scene/Visual";
import type { DrawEnv, Picture } from "./diagramTypes.js";
/**
 * How large a run's leaf is: the rest of the drawing from its corner (`"rest"`), or as far as its marks reach within
 * the drawing, to the next whole pixel (`"reach"`).
 */
export type Sizing = "rest" | "reach";
/**
 * A drawn scene as a visual of its parts (see the module), the canvas filled by `solver` when a layout solver placed
 * them, each leaf sized as `sizing` says (the rest of the drawing from its corner unless told).
 */
export declare const partsOf: (scene: Scene.Scene, solver: string | undefined, sizing?: Sizing) => Visual.Visual<"sync">;
/**
 * A drawing's run giving its visual when it ends (see the module); on the way it peeks the scenes the run peeks, a
 * layout's best so far.
 */
export declare const pictured: (run: Kernel.Run<Scene.Scene>, env: DrawEnv, draws?: ReadonlyArray<keyof Look.Style>) => Kernel.Run<Picture>;
