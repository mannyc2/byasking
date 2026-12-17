/**
 * Responsiveness: a drawing adapts to the width it is given rather than shrinking. Each type lists forms, widest
 * first, and every family ends in a rail.
 *
 * The ladder, per form in order: wrap labels to the room (the drawing does, given the width), tighten spacing one
 * density step, then scale down, never below `minText` (12 px by default, never below 11). Plain code: a restatement
 * is applied without Schema, its tokens naming elements by `id` or by index.
 *
 * @since 1.0.0
 */
import * as Kernel from "@effect-diagram/doc/Kernel";
import type * as Layout from "@effect-diagram/layout/Layout";
import type * as Scene from "@effect-diagram/scene/Scene";
import type * as Visual from "@effect-diagram/scene/Visual";
import type { DrawEnv, Form } from "./internal/run/diagramTypes.js";
export type { Form, Need } from "./internal/run/diagramTypes.js";
/** What fitting needs besides the model. */
export interface Options {
    /** The room in CSS px; absent means natural size, no fitting. */
    readonly width?: number | undefined;
    /** Overrides the look's floor. */
    readonly minText?: number | undefined;
    /** The drawing's context for an attempt's settings, room and last scene, which a form's `needs` is given. */
    readonly context?: ((settings: Layout.Settings, width: number | undefined, previous?: Visual.PreparedVisual) => DrawEnv) | undefined;
    /** The last drawing of this diagram: the attempt that drew it (its form, as tight and as turned) starts from it. */
    readonly previous?: Visual.PreparedVisual | undefined;
}
/**
 * A scene an attempt drew, and what it drew it from (`P`: a visual type's preparation, say), which fitting carries
 * beside the scene untouched: the fitted scene's `from` is its attempt's.
 */
export interface Shot<P> {
    readonly scene: Scene.Scene;
    readonly from: P;
}
/**
 * Runs the ladder over a type's forms. `draw` lays out one attempt with the merged settings, and the last scene when
 * that attempt drew it; fitting chains the attempts as one resumable run, so the runtime can cancel it between slices.
 */
export declare const run: <M>(draw: (model: M, settings: Layout.Settings, width: number | undefined, previous?: Visual.PreparedVisual) => Kernel.Run<Scene.Scene>, forms: ReadonlyArray<Form<M>>, model: M, authored: Layout.Settings, options: Options) => Kernel.Run<Scene.Scene>;
/** How a drawing is drawn for one attempt: the model, the merged settings, the room, and the last scene it reaches. */
type Draw<M, P> = (model: M, settings: Layout.Settings, width: number | undefined, previous?: Visual.PreparedVisual) => Kernel.Run<Shot<P>>;
/**
 * `run` for a drawing that draws its scene from something it keeps (`Shot`): the fitted scene with what its attempt
 * drew it from, so a pipeline finishing a visual type's drawing has the visual's preparation in hand.
 */
export declare const runWith: <M, P>(draw: Draw<M, P>, forms: ReadonlyArray<Form<M>>, model: M, authored: Layout.Settings, options: Options) => Kernel.Run<Shot<P>>;
/**
 * The widths in `[min, max]` where the chosen form changes, found by bisection: a static page writes one drawing
 * per range and switches with container queries (`Svg.responsive`).
 */
export declare const boundaries: <M>(draw: (model: M, settings: Layout.Settings, width: number | undefined) => Kernel.Run<Scene.Scene>, forms: ReadonlyArray<Form<M>>, model: M, authored: Layout.Settings, range: {
    readonly min: number;
    readonly max: number;
    readonly step?: number | undefined;
}) => ReadonlyArray<{
    readonly from: number;
    readonly form: string;
}>;
