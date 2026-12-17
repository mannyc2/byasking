/** Motion between two scenes on the live board: a change plays from the scene on screen, frame by frame. */
import * as Transition from "@effect-diagram/morph/Transition";
import type * as Scene from "@effect-diagram/scene/Scene";
import * as Effect from "effect/Effect";
import { type Live } from "./live.js";
/** A frame of a transition with the held part as the target draws it: the part never lags the pointer. */
export declare const keep: (scene: Scene.Scene, target: Scene.Scene, part: string | undefined) => Scene.Scene;
/** Waits for the next frame, 16 ms on the Clock, the board settled meanwhile: a test steps a change frame by frame. */
export declare const nextFrame: <M, E>(live: Live<M, E>) => Effect.Effect<void, never, never>;
/** Runs a change's frames on the board's one playing fiber: a newer change interrupts it. */
export declare const running: <M, E>(live: Live<M, E>, frames: Effect.Effect<void>) => Effect.Effect<void, never, never>;
/** Shows a scene at once, after clearing any change that plays. */
export declare const cut: <M, E>(live: Live<M, E>, scene: Scene.Scene) => Effect.Effect<void, never, never>;
/**
 * A change from one scene to another as the board plays it: `Transition.between` for 200 ms unless `motion` says
 * otherwise, in its reduced form (a cut or a cross-fade) for a reader who asks for less motion.
 */
export declare const changeOf: (reduced: boolean, from: Scene.Scene, to: Scene.Scene, motion?: Transition.TransitionOptions) => Transition.Transition;
/**
 * Plays from the scene on screen to `to()` for the transition's time on the Clock: in its reduced form (a cut or
 * a cross-fade) for a reader who asks for less motion, or synchronously after clearing any running transition
 * when `animate: false`. The reduced form is `Transition.reduced`: `Motion.reduced` also takes a Timeline, so
 * it would bring the timeline's builder into every bundle with a board. A `to()` that moves while it plays (a drag's
 * newest preview, which its rebase reflows) is followed from the same start: each frame is the way from there to
 * `to()` as it stands then, so what came meanwhile shows as it comes, and the change never ends on a jump.
 */
export declare const play: <M, E>(live: Live<M, E>, to: () => Scene.Scene, motion?: Transition.TransitionOptions, part?: string) => Effect.Effect<void, never, never>;
