import * as Effect from "effect/Effect";
import * as Scope from "effect/Scope";
import type { Ctx } from "../context.js";
import { type Run } from "../drive.js";
import { type Point } from "../space.js";
/** A pick among the held renders, by the run's generator. */
export declare const anyOf: <S, A, R, E>(ctx: Ctx<S, A, R, E>) => (n: number) => number;
/** The listed anchor farthest from the press, or a point 80 px off when none is listed. */
export declare const farthest: <S, A, R, E>(ctx: Ctx<S, A, R, E>) => Point;
/** Sends the points in turn, letting one held render through every `every` samples. */
export declare const walkLanding: <S, A, R, E>(ctx: Ctx<S, A, R, E>, run: Run<S, A, R, E>, points: ReadonlyArray<Point>, every: number, dt?: number) => Effect.Effect<void, import( "../drive.js").Failure, never>;
/**
 * `fresh`: no preview answers an older sample than the one before it; a move's preview names that move's sample and
 * pointer; once input stops (the renders still landing), the last preview answers the last sample.
 */
export declare const fresh: <S, A, R, E>(ctx: Ctx<S, A, R, E>) => Effect.Effect<void, import( "../drive.js").Failure, R>;
/**
 * `escape`: a cancel mid-flight shows the start exactly (no match, no choice, the start scene), stops every render and
 * asks none after; a scope closed mid-render ends the renders, and `awaitSettled` returns.
 */
export declare const escape: <S, A, R, E>(ctx: Ctx<S, A, R, E>) => Effect.Effect<undefined, import( "../drive.js").Failure, R | Exclude<R, Scope.Scope>>;
/** Whether two actions are one: by the target's key where it has one, else `Equal`. */
export declare const sameAction: <S, A, R, E>(ctx: Ctx<S, A, R, E>, a: A, b: A) => boolean;
/**
 * `reach`: a drop takes the move it races first and lands on the choice of the preview that answers it, the latest
 * once the drop has returned (none where the target refuses it); the spec reaches what it lands on, as listed at the
 * press or once the drop has landed, chained or not, unless that preview shows a continuous state, whose numbers no
 * list holds: after a walk to each anchor, after a flick, and racing a move.
 */
export declare const reach: <S, A, R, E>(ctx: Ctx<S, A, R, E>) => Effect.Effect<void, import( "../drive.js").Failure, R>;
