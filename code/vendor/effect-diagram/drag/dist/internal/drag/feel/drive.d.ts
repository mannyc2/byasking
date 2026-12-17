/**
 * Driving a session the way a law does: a press through a gate, each sample sent and its preview awaited (so every
 * sample is answered: drag-semantics §2), renders let through one at a time, settling, and commands; every preview the
 * law sees kept in order. The engine is waited for by turns of the scheduler, never by the clock, so a law runs alike
 * under the TestClock and a live one; an engine that never answers fails the law instead of hanging it.
 */
import type * as Scene from "@effect-diagram/scene/Scene";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import type * as Drag from "../../../Drag.js";
import type { Ctx } from "./context.js";
import * as Gate from "./gate.js";
import { type Point } from "./space.js";
/** A law's finding: what failed, and the values that show it. */
export interface Failure {
    readonly _tag: "LawFailure";
    readonly message: string;
    readonly counterexample: unknown;
}
/** Fails the law run. */
export declare const fail: (message: string, counterexample?: unknown) => Effect.Effect<never, Failure>;
/** Fails the law run unless `ok`. */
export declare const check: (ok: boolean, message: string, counterexample?: () => unknown) => Effect.Effect<void, Failure>;
/** How many turns of the scheduler a law gives the engine to answer: far more than two frames of work. */
export declare const BUDGET = 4000;
/** `n` turns of the scheduler. */
export declare const turns: (n: number) => Effect.Effect<void>;
/** Asks `poll` once a turn until it answers, at most `budget` times. */
export declare const within: <A, E, R>(poll: Effect.Effect<Option.Option<A>, E, R>, budget?: number) => Effect.Effect<Option.Option<A>, E, R>;
/** An effect's value if it ends within the budget's turns; none if it does not. */
export declare const bounded: <A, E, R>(self: Effect.Effect<A, E, R>, budget?: number) => Effect.Effect<Option.Option<A>, E, R>;
/** What led to a preview the law saw: the press, a sample, a render let through, or a command. */
export type Why = "start" | "move" | "landing" | "command";
/** A preview as the law saw it: after what, with the newest sample sent then. */
export interface Seen<A> {
    readonly preview: Drag.Preview<A>;
    readonly sample: Drag.PointerSample;
    readonly why: Why;
}
/** A session the law drives, its gate, and every preview it saw. */
export interface Run<S, A, R, E> {
    readonly session: Drag.Session<S, A>;
    readonly gate: Gate.Gate<S, A, R, E>;
    readonly seen: Array<Seen<A>>;
    /** The newest sample sent. */
    sample: Drag.PointerSample;
    /** The newest preview seen. */
    last: Drag.Preview<A>;
}
/** The first sample's time: any will do, so long as time runs on from it. */
export declare const T0 = 1000;
/** The press sample's `seq`. */
export declare const SEQ0 = 1;
/** A frame at 120 Hz and at 60 Hz, in ms. */
export declare const HZ120: number;
export declare const HZ60: number;
/** What a run starts from: the case's state and scene unless given, pressed at the part's grip unless `at` says. */
export interface Begin<S> {
    readonly opened?: boolean | undefined;
    readonly state?: S | undefined;
    readonly scene?: Scene.Scene | undefined;
}
/** Presses the part through a gate (holding renders unless `opened`) and checks the start preview. */
export declare const begin: <S, A, R, E>(ctx: Ctx<S, A, R, E>, options?: Begin<S>) => Effect.Effect<Run<S, A, R, E>, Failure, import("effect/Scope").Scope | R>;
/** Reads the newest preview and keeps it if it is new. */
export declare const glance: <S, A, R, E>(run: Run<S, A, R, E>, why: Why) => Effect.Effect<Drag.Preview<A>, never, never>;
/** Sends a sample at a screen point at time `t`, and waits for the preview that answers it. */
export declare const moveAt: <S, A, R, E>(run: Run<S, A, R, E>, at: Point, t: number, coalesced?: ReadonlyArray<{
    readonly at: Point;
    readonly t: number;
}>) => Effect.Effect<Drag.Preview<A>, Failure, never>;
/** Sends a sample `dt` ms after the last, at a screen point, and waits for the preview that answers it. */
export declare const move: <S, A, R, E>(run: Run<S, A, R, E>, at: Point, dt: number) => Effect.Effect<Drag.Preview<A>, Failure, never>;
/** Sends samples at each point in turn, `dt` ms apart. */
export declare const walk: <S, A, R, E>(run: Run<S, A, R, E>, points: ReadonlyArray<Point>, dt: number) => Effect.Effect<void, Failure, never>;
/** Sends `n` samples where the pointer is, `dt` ms apart. */
export declare const rest: <S, A, R, E>(run: Run<S, A, R, E>, n: number, dt: number) => Effect.Effect<void, Failure, never>;
/** Lets one held render through (the one `pick` chooses), waits for it to end, and keeps what the drag shows then. */
export declare const land: <S, A, R, E>(run: Run<S, A, R, E>, pick: (waiting: number) => number) => Effect.Effect<boolean, never, never>;
/** Lets the first held render `which` picks through, as `land` does; false, and none let through, where it picks none. */
export declare const landWhere: <S, A, R, E>(run: Run<S, A, R, E>, which: (job: Gate.Job<S>) => boolean) => Effect.Effect<boolean, never, never>;
/** Lets every render through, now and later, and waits for the drag to settle (`awaitSettled`). */
export declare const settle: <S, A, R, E>(run: Run<S, A, R, E>) => Effect.Effect<undefined, Failure, never>;
/**
 * Lets every render through, waits for the drag to settle, and keeps the settled preview: the one a law may compare
 * with what the drag shows, since an unsettled preview's scene need not stand for it yet (drag-semantics §5).
 */
export declare const settledPreview: <S, A, R, E>(run: Run<S, A, R, E>) => Effect.Effect<Drag.Preview<A>, Failure, never>;
/** Sends samples at each point in turn, `dt` ms apart, letting the drag settle after each. */
export declare const walkSettled: <S, A, R, E>(run: Run<S, A, R, E>, points: ReadonlyArray<Point>, dt: number) => Effect.Effect<void, Failure, never>;
/** Runs a command on the session within the budget, then keeps what the drag shows. */
export declare const command: <S, A, R, E, X>(run: Run<S, A, R, E>, name: string, self: Effect.Effect<X>) => Effect.Effect<X, Failure, never>;
/** A preview's stamps and choice, for a counterexample. */
export declare const summary: <A>(p: Drag.Preview<A>) => {
    pointerSeq: number;
    epoch: number;
    matchId: string;
    choice: Option.Option<A>;
    continuous: boolean;
    pointer: Scene.Point;
};
/** Whether two options hold equal values (`Equal.equals`). */
export declare const sameOption: <A>(a: Option.Option<A>, b: Option.Option<A>) => boolean;
