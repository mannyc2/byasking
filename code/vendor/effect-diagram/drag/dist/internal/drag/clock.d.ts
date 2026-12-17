/**
 * The drag engine's pieces run on a clock instead of under a pointer (DESIGN-3 §8, §11, §17): a `vary`'s numbers
 * solved to the end so its point lands on a target; where a press lands in a state a drag reaches, read off the state
 * drawn, as the engine reads every state's target and holds a floating part; every action a part's drags reach; and a
 * drag replayed along a path from its press, each frame read once every render behind it has landed. Their failure is
 * the drag's own `Unreachable`: the drag imports nothing of motion (spec 03 §1.6, PAT-19).
 */
import type * as Scene from "@effect-diagram/scene/Scene";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import * as Stream from "effect/Stream";
import type { Preview, Spec, StartOptions, Target } from "./dragTypes.js";
type Point = Scene.Point;
declare const Unreachable_base: Schema.Class<Unreachable, Schema.TaggedStruct<"Unreachable", {
    /** Why, in words: how near the solve came, or what the target refused. */
    readonly reason: Schema.String;
}>, import("effect/Cause").YieldableError & {
    readonly "~effect-diagram/drag/Unreachable": unique symbol;
}>;
/**
 * What `Drag.solve` and `Drag.targetOf` fail with: a point no numbers of the vary reach, a spec that is no vary, an
 * action its target refuses, or a state that draws no such part. `reason` says which, for a reader. Its tag and shape
 * are those of motion's `Script.Unreachable`, so a script's seam that solves a drag fails as it did; the class is the
 * drag's own.
 *
 * @stability unstable
 */
export declare class Unreachable extends /*#__PURE__*/ Unreachable_base {
}
/**
 * `Drag.solve`: the vary's numbers that put its guessed point on `at`, by the solver in context (`Drag.VarySolver`,
 * Levenberg-Marquardt where none is), run again from where it stopped till the point comes no nearer.
 */
export declare const solve: <M, A>(spec: Spec<M, A>, at: Point, options?: {
    readonly tolerance?: number | undefined;
}) => Effect.Effect<ReadonlyArray<number>, Unreachable>;
/**
 * `Drag.targetOf`: the state an action makes, drawn from the scene the drag starts on, and the press read in it: the
 * grabbed point there, and the press as far from it as it was from the grabbed point in the scene pressed, the offset a
 * floating part keeps (`Memory.offset`). A state that gives back the start is the start, read in the scene the drag
 * started on, as the engine reads it (match.ts `checked`): not drawn afresh.
 */
export declare const targetOf: <S, A, R, E>(target: Target<S, A, R, E>, state: S, scene: Scene.Scene, part: string, at: Point, action: A) => Effect.Effect<Point, Unreachable | E, R>;
/**
 * `Drag.actionsOf`: every action a part's drags reach, wherever a board grabs it: a line pressed at each end, any
 * other part at its centre; each key once, in the keyboard's order, each as a drop there lands it (`onDrop`'s maps).
 */
export declare const actionsOf: <S, A, R, E>(target: Target<S, A, R, E>, state: S, scene: Scene.Scene, part: string) => ReadonlyArray<A>;
/**
 * `Drag.play`: a session pressed at the path's first point (screen px through `camera`, the scene's own without one),
 * moved to each next one, each preview read once every render behind it has landed.
 */
export declare const play: <S, A, R, E>(target: Target<S, A, R, E>, state: S, scene: Scene.Scene, part: string, path: Iterable<Point>, options?: Pick<StartOptions<S, A>, "keep" | "spec" | "camera">) => Stream.Stream<Preview<A>, never, R>;
export {};
