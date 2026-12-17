/**
 * A press: a drag's memory built from its keyed spec, one leaf per discrete state with its guess, one memory per
 * `vary`, nothing drawn and, but for the start's own state, nothing checked (O(states)). The start's own state is
 * drawn already (the press's scene is its render), so where it has no guess the states with none are checked till it is
 * found, and its target is the grabbed point in that scene. A press shows the start till the pointer leaves the tremor
 * radius about it; a switch's or a rebase's new start is matched at once, at the pointer. Plain.
 */
import * as Scene from "@effect-diagram/scene/Scene";
import type { Grab } from "./dragTypes.js";
import type { Kernel } from "./kernel.js";
import { type Check, type FeelPx, type Memory } from "./memory.js";
import type { Keyed } from "./nodes.js";
import type { VarySolverShape } from "./services.js";
type Point = Scene.Point;
export interface PressOptions<M, A> {
    readonly model: M;
    readonly scene: Scene.Scene;
    readonly part: string;
    /** The pointer, in the scene's space. */
    readonly at: Point;
    readonly t: number;
    readonly root: Keyed<M, A>;
    readonly check: Check<M, A>;
    readonly keep: number;
    readonly grab: Grab;
    /** The pointer's offset from the grabbed point, the drag's press's; absent, this press's own. */
    readonly offset?: Point | undefined;
    readonly feel: FeelPx;
    readonly solver: VarySolverShape;
    readonly kernel: Kernel;
    readonly before?: A | undefined;
    readonly beforeKeys?: ReadonlyArray<string> | undefined;
    readonly chain?: ((before: A, after: A) => A) | undefined;
    readonly heldAfter?: ((part: string, action: A, grab: Grab, state: M) => string) | undefined;
    /** Match at once: a switch's new start (a rebase's matches once built). A press waits out the tremor radius. */
    readonly decide: boolean;
}
/** Builds a drag's memory from its keyed spec. Plain, O(states). */
export declare const press: <M, A>(o: PressOptions<M, A>) => Memory<M, A>;
export {};
