/**
 * The transitions a timeline shows between its scenes, from `@effect-diagram/morph/Transition`: the default length
 * and fade, a transition and its reduced form, and a mark faded. The morph itself lives in `@effect-diagram/morph`.
 */
import * as Transitions from "@effect-diagram/morph/Transition";
import type * as Scene from "@effect-diagram/scene/Scene";
/** A transition's length (ms) when its options give none. */
export declare const DURATION = 200;
/** The cross-fade (ms) a reduced motion cuts with when its options give none. */
export declare const FADE = 150;
/** A transition's length in ms, as its options give it (`DURATION` unless they do). */
export declare const durationOf: (options: Transitions.TransitionOptions | undefined) => number;
/** A transition between two scenes. */
export declare const between: (from: Scene.Scene, to: Scene.Scene, options?: Transitions.TransitionOptions) => Transitions.Transition;
/** A transition's reduced form, at once: what stays put stays, everything else cross-fades over `fade` ms. */
export declare const softly: (from: Scene.Scene, to: Scene.Scene, options: Transitions.TransitionOptions, fade: number) => Transitions.Transition;
/** A transition's reduced form, keeping how its marks pair. */
export declare const reducedTransition: (m: Transitions.Transition, o?: {
    readonly fade?: number | undefined;
}) => Transitions.Transition;
/** A mark at `f` of its opacity; `f` is held to 0 to 1, so a curve past its end never shows a mark more than drawn. */
export declare const faded: (m: Scene.Mark, f: number) => Scene.Mark;
