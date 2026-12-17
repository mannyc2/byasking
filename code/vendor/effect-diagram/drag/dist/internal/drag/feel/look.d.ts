import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import type * as Drag from "../../../Drag.js";
import { type Ctx, type Listed } from "./context.js";
import { type Begin, type Failure, type Run, type Seen } from "./drive.js";
import { type Point } from "./space.js";
/** The press on the screen. */
export declare const pressAt: <S, A, R, E>(ctx: Ctx<S, A, R, E>) => Point;
/** A listed state and where the pointer finds it on the screen. */
export interface Anchor<S, A> {
    readonly listed: Listed<S, A>;
    readonly at: Point;
}
/** The listed states that have anchors, with each anchor on the screen. */
export declare const screenAnchors: <S, A, R, E>(ctx: Ctx<S, A, R, E>) => ReadonlyArray<Anchor<S, A>>;
/** Where the pointer finds each listed state, on the screen. */
export declare const anchorPoints: <S, A, R, E>(ctx: Ctx<S, A, R, E>) => ReadonlyArray<Point>;
/**
 * The key the held part goes by in a preview: the shown state's word for it, its action applied to `held.state` (the
 * case's, or after a rebase the edit's). Until the shown state's render lands (drag-semantics §5) an unsettled preview
 * may still show the start's scene, which draws the part under the press's key.
 */
export declare const heldIn: <S, A, R, E>(held: Pick<Ctx<S, A, R, E>, "target" | "part" | "grab" | "state">, preview: Drag.Preview<A>) => string;
/**
 * Where the pointer holds the grab in a preview, on the screen: where the grab sits on the held part, and the press's
 * offset from it (`Pressed.offset`), so it is under the pointer where the engine holds it; none when the preview does
 * not draw the part.
 */
export declare const heldGrip: <S, A, R, E>(ctx: Ctx<S, A, R, E>, preview: Drag.Preview<A>) => Option.Option<Point>;
/**
 * Runs `body` on a session pressed as `options` says, in a scope of its own; every held render is let go after, and a
 * scope that does not close within the budget fails the law rather than hang it.
 */
export declare const session: <S, A, R, E, X>(ctx: Ctx<S, A, R, E>, options: Begin<S>, body: (run: Run<S, A, R, E>) => Effect.Effect<X, Failure, R>) => Effect.Effect<X, Failure, R>;
/**
 * Lets every render through, waits for the drag to settle, and rests at the pointer for `2 · admitMs`: every render
 * asked so far has landed and been admitted, so what follows depends on the pointer alone.
 */
export declare const ready: <S, A, R, E>(ctx: Ctx<S, A, R, E>, run: Run<S, A, R, E>) => Effect.Effect<void, Failure, never>;
/** The same law run at another zoom (its tally and generator shared). */
export declare const atZoom: <S, A, R, E>(ctx: Ctx<S, A, R, E>, zoom: number) => Ctx<S, A, R, E>;
/** Each listed anchor with the nearest other one, in the scene's space, each pair once. */
export declare const pairsOf: <S, A, R, E>(ctx: Ctx<S, A, R, E>) => ReadonlyArray<readonly [Point, Point]>;
/** The matchIds a run saw, each run of one id once. */
export declare const idsOf: <A>(seen: ReadonlyArray<Seen<A>>) => ReadonlyArray<string>;
