/**
 * A gate on a target's renders: the law hands the session a target whose `render` waits until the law lets it through,
 * so a law chooses when and in what order speculative renders land, and sees each render start and end (with the
 * scene it drew from) without reading the engine. Plain, apart from the render it wraps.
 */
import type * as Scene from "@effect-diagram/scene/Scene";
import * as Deferred from "effect/Deferred";
import type * as Drag from "../../../Drag.js";
/** Where a render is: held at the gate, drawing, or over (drawn, failed, or interrupted by the engine). */
export type JobStatus = "waiting" | "running" | "done" | "failed" | "interrupted";
/** One render the engine asked for: the state, the scene it draws from, and where it is. */
export interface Job<S> {
    readonly id: number;
    readonly state: S;
    readonly from: Scene.Scene;
    status: JobStatus;
    readonly go: Deferred.Deferred<void>;
}
/** A target behind a gate, and the gate's controls. */
export interface Gate<S, A, R, E> {
    /** The target to start the session with: its renders pass the gate. */
    readonly target: Drag.Target<S, A, R, E>;
    /** Every render asked for, in the order asked. */
    readonly jobs: ReadonlyArray<Job<S>>;
    /** Lets every waiting render through, and every later one at once. */
    readonly open: () => void;
    /** Holds every later render at the gate. */
    readonly hold: () => void;
    /** Lets one waiting render through, the one at `pick(n)` of the `n` waiting; none when none waits. */
    readonly release: (pick: (waiting: number) => number) => Job<S> | undefined;
    /** The renders held at the gate, oldest first. */
    readonly waiting: () => ReadonlyArray<Job<S>>;
    /** The renders not over: held or drawing. */
    readonly live: () => ReadonlyArray<Job<S>>;
}
/** Whether a render is over: drawn, failed or interrupted. */
export declare const over: (status: JobStatus) => boolean;
/** A gate on `target`'s renders, open or holding from the start. */
export declare const make: <S, A, R, E>(target: Drag.Target<S, A, R, E>, opened: boolean) => Gate<S, A, R, E>;
