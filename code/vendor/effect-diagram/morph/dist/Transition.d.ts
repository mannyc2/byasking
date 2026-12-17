/**
 * Transitions: two scenes and the way between them, seekable at any time. Marks pair by id, then by part, data key
 * (a text by its words) and data row, in the order `match` gives (and by nearness when it asks), with given splits
 * and merges first; each pair tweens along the curve (a spring's curve when `spring` is given), entering marks fade in
 * (staggered when asked) and leaving ones fade out, and the canvas moves from the one size to the other. Shapes morph
 * with every corner kept, windings matched and missing contours grown from a point; transforms and the camera move
 * in polar form; colours written out blend in premultiplied OKLab (OKLCH when asked), a palette token or a dash
 * change cross-fades two copies. At and after its end a transition is `to` itself.
 *
 * `reduced` is the form for `prefers-reduced-motion`: what stays put stays, and everything else cross-fades over a
 * short fade. Motion, drag and board all take these options.
 *
 * @since 1.0.0
 */
import * as Scene from "@effect-diagram/scene/Scene";
import * as Visual from "@effect-diagram/scene/Visual";
import * as Duration from "effect/Duration";
import * as Inspectable from "effect/Inspectable";
import type * as Pipeable from "effect/Pipeable";
import * as Curve from "./Curve.js";
import type * as Morph from "./Morph.js";
/** A transition's brand: an own string key every transition carries. `isTransition` checks it. */
export declare const TypeId: "~effect-diagram/morph/Transition";
/** The type of a transition's brand. */
export type TypeId = typeof TypeId;
/** How a transition plays, shared by `Motion`, `Drag` and `Board`: its length, curve, stagger, and how marks blend. */
export interface TransitionOptions extends Morph.MorphOptions {
    /** Its length (a number is ms; 200 ms unless given). */
    readonly duration?: Duration.Input | undefined;
    /** The curve every pair moves along (`ease-in-out` unless given; `spring` wins). */
    readonly curve?: Curve.Curve | Curve.CurveSpec | undefined;
    /** A spring every pair moves along: its curve, which starts at its own velocity and lands exactly. */
    readonly spring?: Curve.SpringConfig | undefined;
    /** The delay between successive entering marks. */
    readonly stagger?: Duration.Input | undefined;
}
/** Two scenes and the way between them, seekable. Pipeable and inspectable. */
export interface Transition extends Pipeable.Pipeable, Inspectable.Inspectable {
    /** The transition's brand. */
    readonly [TypeId]: TypeId;
    /** Where it starts (a prepared visual's scene at rest). */
    readonly from: Scene.Scene;
    /** Where it ends (a prepared visual's scene at rest). */
    readonly to: Scene.Scene;
    /** Its length, in ms. */
    readonly durationMs: number;
    /** Its length. */
    readonly duration: Duration.Duration;
    /** The scene at a time (a number is ms): `from` at or before 0, `to` at or after the end. */
    readonly at: (time: Duration.Input) => Scene.Scene;
    /** The scene at `ms`: `at` for a hot loop, with nothing to parse. */
    readonly sample: (ms: number) => Scene.Scene;
}
/** Whether a value is a transition. Total: any value may be asked. */
export declare const isTransition: (u: unknown) => u is Transition;
/** A transition between two scenes or prepared visuals. */
export declare const between: (from: Scene.Scene | Visual.PreparedVisual, to: Scene.Scene | Visual.PreparedVisual, options?: TransitionOptions) => Transition;
/**
 * A transition's form for `prefers-reduced-motion`: marks that stay where they stood and draw alike stay, everything
 * else cross-fades evenly over `fade` (150 ms unless given, the whole transition when it is shorter), keeping how its
 * marks pair. Its length is the transition's. Subject first, or piped.
 */
export declare const reduced: {
    (options?: {
        readonly fade?: Duration.Input | undefined;
    }): (self: Transition) => Transition;
    (self: Transition, options?: {
        readonly fade?: Duration.Input | undefined;
    }): Transition;
};
