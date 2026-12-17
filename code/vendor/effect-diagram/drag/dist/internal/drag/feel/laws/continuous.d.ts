import * as Effect from "effect/Effect";
import type { Ctx } from "../context.js";
import { type Run } from "../drive.js";
import { type Near } from "../rate.js";
/** Samples enough for any fade to end by time: `2 · admitMs` at 120 Hz. */
export declare const settleFrames: <S, A, R, E>(ctx: Ctx<S, A, R, E>) => number;
/**
 * Continuous previews glide: from one settled preview to the next in an epoch (`settledPairs`), no mark changes more
 * than twice what the listed states change per px of the pointer's move, at the press or where either preview's state
 * is (`near`), and half a px, and as much as two the pointer passes and cannot tell apart change it (`rate.ts`).
 */
export declare const glides: <S, A, R, E>(ctx: Ctx<S, A, R, E>, run: Run<S, A, R, E>, near: Near<A, R>) => Effect.Effect<void, import( "../drive.js").Failure, R>;
/**
 * `follow`: in a settled continuous preview the grabbed point is no farther from the pointer than the pointer is from
 * the nearest listed state's anchor (and half a px): under it wherever a listed state could put it. Near two anchors
 * under a px apart, the farther of them (`twinReach`): an engine may show either. At rest at each end of the walk, past
 * the anchors, the preview is the state it shows, drawn (`drawnAtRest`).
 */
export declare const follow: <S, A, R, E>(ctx: Ctx<S, A, R, E>) => Effect.Effect<void, import( "../drive.js").Failure, R>;
/**
 * `blend`: walking in 1.5 px steps through the anchors and well past them, settling at each, continuous previews glide
 * (`glides`), every continuous frame, settled or not, shows no more than the pointer explains with the fade it pays for
 * (`paced`), and the state each shows glides too (`statesGlide`).
 */
export declare const blend: <S, A, R, E>(ctx: Ctx<S, A, R, E>) => Effect.Effect<void, import( "../drive.js").Failure, R>;
/**
 * `betweenExactAtVertices`: settled at a listed state's anchor, a continuous preview is that state's render, every mark
 * within `EXACT` px. At an anchor with twins, which the pointer cannot tell apart, it may show either twin's render or
 * any split between them: each mark as far off the render and off a twin's as the two draw it apart (`twinsOf`), and
 * `EXACT` px.
 */
export declare const betweenExactAtVertices: <S, A, R, E>(ctx: Ctx<S, A, R, E>) => Effect.Effect<void, import( "../drive.js").Failure, R>;
/**
 * `betweenFarField`: `farPx` or more outside the anchors' hull, a settled continuous preview that blends the listed
 * renders (every mark within their span) is a mix of at most two of them (or the start), within half a px.
 */
export declare const betweenFarField: <S, A, R, E>(ctx: Ctx<S, A, R, E>) => Effect.Effect<void, import( "../drive.js").Failure, R>;
