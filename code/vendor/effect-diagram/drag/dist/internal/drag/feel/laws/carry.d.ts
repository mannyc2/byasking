import * as Effect from "effect/Effect";
import { type Ctx } from "../context.js";
/**
 * `handoff`: walking straight through each anchor at a steady 3 px a frame, renders landing, every preview draws the
 * held part, a grab that was following the pointer stays under it through each switch, and the velocity is the
 * pointer's (within 10%) at every preview, a switch's too.
 */
export declare const handoff: <S, A, R, E>(ctx: Ctx<S, A, R, E>) => Effect.Effect<void, import( "../drive.js").Failure, R>;
/**
 * `chainRoundTrip`: out through one or two anchors and back along the same points to the press, settled, the scene is
 * the start's (the grab where it was) within half a px, and a drop lands on the start (nothing, or an equal state).
 * Where the drag ends continuous, the drop lands nothing at all: a continuous state's numbers come back only as near as
 * its solver comes, and a scene back within half a screen px of the start's is the start, not an edit.
 */
export declare const chainRoundTrip: <S, A, R, E>(ctx: Ctx<S, A, R, E>) => Effect.Effect<void, import( "../drive.js").Failure, R>;
/**
 * `rebase`: an edit by another part mid-drag, renders pending, is decided as asked (`Regenerate`, or a `Rebase` keeping
 * all), holds the latest choice, and starts the next epoch; renders asked from then are drawn from the edit's scene; a
 * grab under the pointer stays under it; no frame of the reflow draws a part oftener than the scenes either side of it
 * (`pairsByPart`); and the other marks reflow (`reflows`).
 */
export declare const rebase: <S, A, R, E>(ctx: Ctx<S, A, R, E>) => Effect.Effect<void, import( "../drive.js").Failure, R>;
