import * as Effect from "effect/Effect";
import type { Ctx } from "../context.js";
/**
 * `small`: the match goes back to what it showed before a switch only after `stickinessPx` of the pointer's travel
 * (swaying across every switch found between neighbouring anchors), and continuous states glide (`glides`, over the
 * scan from one anchor to the other, settled at each step).
 */
export declare const small: <S, A, R, E>(ctx: Ctx<S, A, R, E>) => Effect.Effect<void, import( "../drive.js").Failure, R>;
/**
 * `zoomInvariance`: every feel distance is screen px (drag-semantics §7), so at every zoom but 1, each hysteresis band
 * between an anchor and its neighbour, where the matches show their states hand over directly (`band`), is as wide on
 * the screen as at zoom 1, to `3 · FINE` px. One scene path's matches are not held equal: where a screen-px gap decides
 * them (`whenFar`'s), the path crosses it at one zoom and rightly not at another. At zoom 1 alone it has nothing to
 * compare: it checks nothing.
 */
export declare const zoomInvariance: <S, A, R, E>(ctx: Ctx<S, A, R, E>) => Effect.Effect<void, import( "../drive.js").Failure, R>;
/**
 * `rateInvariance`: one path sent at 120 Hz and at 60 Hz with every other point coalesced shows the same deduplicated
 * matches at the points both sample (`atFrameEnds`) and gives a release velocity within 5%; and sent back a step where
 * its match first changes (`backOf`), so a coalesced point alone crosses into a state, the same deduplicated matches
 * there too.
 */
export declare const rateInvariance: <S, A, R, E>(ctx: Ctx<S, A, R, E>) => Effect.Effect<void, import( "../drive.js").Failure, R>;
/**
 * `order`: whenever and in whatever order the renders land (each as soon as it is asked; or held from the press till
 * the pointer is at a stop, let through there first-asked first, last-asked first, or in three seeded orders, and held
 * again through a tour and back till the drag settles), every two arrivals settle alike: the same match, and a
 * continuous state's scene within half a px. An engine that renders one at a time lands them in the order it asks
 * them whatever the gate picks, so the landings as asked, each under the pointer where it was asked, are what tell its
 * arrivals apart; and where no render waited with another at the stop, every pick lets them through alike, and the
 * first held arrival stands for the rest, which would replay it. A drag that asks for another render each time one
 * lands at the stop, the pointer resting there, never runs them out, and fails (`landAtStop`).
 */
export declare const order: <S, A, R, E>(ctx: Ctx<S, A, R, E>) => Effect.Effect<void, import( "../drive.js").Failure, R>;
