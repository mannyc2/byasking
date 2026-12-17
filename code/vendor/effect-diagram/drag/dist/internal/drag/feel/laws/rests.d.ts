import * as Effect from "effect/Effect";
import type { Ctx } from "../context.js";
/**
 * `still`: over any stretch with the pointer within half a px and no command, the match holds, and no mark changes
 * faster than a whole fade over `admitMs` (the scene's diagonal per `admitMs`), renders landing meanwhile: its box, its
 * opacity, or its fill's or stroke's colour (OKLab, its lightness as okhsl's toe reads it: `lightness`), a whole change
 * (black to white) counted as a whole fade, each frame's colour allowed its rounding to whole bytes (`restHolds`). The
 * first stop is reached by a move past the press's tremor radius (`movedTo`), so a rest holds a match a move has made,
 * never meets the first one (drag-semantics §1).
 */
export declare const still: <S, A, R, E>(ctx: Ctx<S, A, R, E>) => Effect.Effect<void, import( "../drive.js").Failure, R>;
/**
 * `jitter`: at a still point a move has matched (one inside the press's tremor radius reached from past it, `movedTo`:
 * drag-semantics §1), once settled, a second of tremor uniform in a `jitterPx` disk never changes the match and moves
 * no mark more than 4 px from where it was, twice the tremor's reach for a mark that moves with the pointer, times what
 * the listed renders move it per px of the pointer where it moves faster: read as `glides` reads it at the still point,
 * there and at the press, the larger, a mark at a time (`marksNear`), with no half px (`outrunEach`).
 */
export declare const jitter: <S, A, R, E>(ctx: Ctx<S, A, R, E>) => Effect.Effect<void, import( "../drive.js").Failure, R>;
/**
 * `nestedReflow`: resting a px or three either side of every edge of every mark that is not the held part's (at the
 * start and in every listed render), renders landing, the match never flips back and forth (a, b, a in one epoch).
 */
export declare const nestedReflow: <S, A, R, E>(ctx: Ctx<S, A, R, E>) => Effect.Effect<void, import( "../drive.js").Failure, R>;
/**
 * `flick`: under flicks of 20 to 120 px a frame with reversals of 120° or more, `pointerSeq` never goes back and no
 * match flips back and forth at a rest; and a frame pays a third of `admitPx` at most (`paysAThird`).
 */
export declare const flick: <S, A, R, E>(ctx: Ctx<S, A, R, E>) => Effect.Effect<void, import( "../drive.js").Failure, R>;
