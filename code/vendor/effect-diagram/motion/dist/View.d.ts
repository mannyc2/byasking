/**
 * The camera and the page's scroll, each an actor. The camera's states are views (where it looks and how far in),
 * solved and never written: the smallest that fits what must show into the frame's focus, within the zoom limits,
 * and kept inside the picture when drawn. Its facts say what should be in view (the action, the whole page, some
 * parts, a part followed), its moves pan and zoom for longer the farther they go, and a press with force shakes it,
 * as a setting written once. The page's scroll is a line of its own, which the actors on the page ride.
 *
 * @since 1.0.0
 * @stability unstable
 */
import * as Views from "./internal/motion/view.js";
export type { Size } from "./internal/motion/view.js";
export { Fact, Followed, LookedAt, Shot, View } from "./internal/motion/viewTypes.js";
export type { CameraOptions, Framing, Pace, ScrollerOptions, Shake } from "./internal/motion/viewTypes.js";
/**
 * The smallest view that fits a box of the page into a frame's focus, padded, within the zoom limits.
 * @stability unstable
 */
export declare const solve: (box: import( "./Page.js").Box, frame: Views.Size, framing?: import( "./View.js").Framing) => import( "./View.js").View;
/**
 * The part of the frame a view shows with the page scrolled: kept inside the picture.
 * @stability unstable
 */
export declare const crop: (view: import( "./View.js").View, scroll: number, frame: Views.Size) => import( "./Page.js").Box;
/**
 * The map from the frame to the screen that shows a view's crop: a scene's camera.
 * @stability unstable
 */
export declare const matrix: (view: import( "./View.js").View, scroll: number, frame: Views.Size) => import("@effect-diagram/scene/Scene").Matrix;
/**
 * Whether a box of the page shows inside an area of the screen (the whole frame unless given) under a view: the
 * camera's check.
 * @stability unstable
 */
export declare const shows: (view: import( "./View.js").View, scroll: number, frame: Views.Size, box: import( "./Page.js").Box, area?: import( "./Page.js").Box) => boolean;
/**
 * The camera as an actor, framing some parts of the page, a box or all of it. The action and a follow are read from
 * the lines a camera watches, which `plan` does.
 * @stability unstable
 */
export declare const camera: (framing?: import( "./View.js").Framing) => import( "./Script.js").Actor<import( "./View.js").View, import( "./View.js").Fact>;
/**
 * The view of some parts of the page, as a camera with this framing solves it.
 * @stability unstable
 */
export declare const lookingAt: (parts: import("effect/Array").NonEmptyReadonlyArray<string>, framing?: import( "./View.js").Framing) => import("effect/Effect").Effect<import( "./View.js").View, import( "./Script.js").ScriptError, import( "./Page.js").Page>;
/**
 * Plans a film's camera: its shots read against the lines it watches and the page's scroll, planned from its opening
 * view, with a shake laid over it for every press with force. Its moments and Problems are at the shots written.
 * @stability unstable
 */
export declare const plan: <R = never>(shots: import( "./Script.js").Script<{
    readonly at: readonly [string, ...string[]] | "page" | {
        readonly x: number;
        readonly y: number;
        readonly width: number;
        readonly height: number;
    } | "action";
    readonly _tag: "LookedAt";
    readonly id?: string;
    readonly by?: string;
} | {
    readonly _tag: "Followed";
    readonly part: string;
    readonly id?: string;
    readonly by?: string;
}>, options?: import( "./View.js").CameraOptions<R> | undefined) => import("effect/Effect").Effect<import( "./Script.js").Line<{
    readonly x: number;
    readonly y: number;
    readonly zoom: number;
}, never>, never, import( "./Page.js").Page | R>;
/**
 * The page's scroll as an actor: a `Scrolled` fact scrolls to show its part, by a move of its own.
 * @stability unstable
 */
export declare const scroller: (options?: import( "./View.js").ScrollerOptions) => import( "./Script.js").Actor<number>;
/**
 * The page at its top: a scroll's first state.
 * @stability unstable
 */
export declare const top = 0;
