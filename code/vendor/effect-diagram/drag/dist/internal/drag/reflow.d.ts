import type * as Scene from "@effect-diagram/scene/Scene";
import { type Hold, type Memory } from "./memory.js";
/** How long the marks an edit moved take to get where they go, ms. */
export declare const REFLOW_MS = 150;
/** A reflow under way: the scene on screen when it began, and when it began (the drag's time, ms). */
export interface Reflow {
    readonly from: Scene.Scene;
    readonly startedAt: number;
}
/**
 * Where the held part's grabbed point is drawn in the scene on screen as an edit lands, `part` the key it has there,
 * where it is under the pointer (within half a screen px of where the pointer holds it, `heldAt`): what the drag keeps
 * it at, whatever the edit does to it (law 14(a)). None where it is elsewhere, as a landing's fade draws it on its way.
 */
export declare const keptGrabOf: <M, A>(m: Memory<M, A>, scene: Scene.Scene, part: string) => Scene.Point | undefined;
/**
 * The held part kept where an edit found it on screen (law 14(a)): its grabbed point was drawn at `was` and the new
 * scene draws it at `now`; none where either is not drawn, or where they are one point.
 */
export declare const holdOf: (was: Scene.Point | undefined, now: Scene.Point | undefined) => Hold | undefined;
/** How far a reflow has gone at `now`, from 0 to 1. */
export declare const progressOf: (reflow: Reflow, now: number) => number;
/** Whether two scenes differ outside the held part: an edit moved, added or took away a mark the drag does not hold. */
export declare const movesOutside: (from: Scene.Scene, to: Scene.Scene, part: string) => boolean;
/**
 * The scene `progress` of the way from `from` to `to`: every mark outside the held part blended by id
 * (`Morph.between`: geometry in a straight line, a mark only one of them has fading), the held part's marks as `to`
 * draws them throughout, where the blend first draws the held part; `to` itself once there. A mark is its id, so where
 * a scene numbers its marks by place (as `Visual` does) and an edit reorders the parts, an id `to` gives the held part
 * is the held part's from the first frame, and one the held part had that `to` gives another part is that part's.
 */
export declare const reflowed: (from: Scene.Scene, to: Scene.Scene, part: string, progress: number) => Scene.Scene;
