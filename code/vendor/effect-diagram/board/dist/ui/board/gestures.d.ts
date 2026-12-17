/**
 * The board's gestures, in one mount on its box, reported as they come: the pointer in the view's px (the drawing's
 * viewBox), captured for a press, each at its event's time, and a move with the points the browser merged into it
 * (`getCoalescedEvents`), each at its own; the box's width and the measured copies of the page's cards; the wheels the
 * board takes, and two fingers. An event's time is on the Effect `Clock`: the Clock's now as the mount hears it, less
 * the event's age on the page's clock (`performance.now() - timeStamp`), so a sample the view sends late keeps it.
 * Which wheels are the board's follows the page's `wheelBehavior` (`ViewAdapter.wheelBehavior`,
 * the mount's args): every wheel where it is "zoom" or "pan", none where it is "none", and where it is not given only
 * Control or Command with the wheel (a trackpad's pinch comes so), so an embedded board never takes the page's scroll.
 * A wheel the board takes has its default prevented; any other is the page's, and scrolls. A pointer on a plugin's
 * own part (`data-ed-own`, a minimap) is the plugin's. A touch's press waits till it is known (spec 04 §3.3): sent at
 * the touch's release, or at a move the page can't take (the touch landed under `touch-action: none`, as the view draws
 * a part that moves), as it was heard, at its own point and time; where the page takes the touch (its
 * `pointercancel`) or a second finger lands first, nothing of the touch is sent. A mouse's or a pen's press goes at
 * once. A pinch is two fingers: a mouse or a pen is never a pinch's, and a finger that lands while a mouse or a pen
 * holds a press is ignored, nothing of it sent, so the press or its drag carries on (spec 04 §3.3). The page's scroll
 * under a still mouse, which fires no move, sends the mouse's last point on the screen again as its move, read against
 * where the box is now, so the board's hover follows the mouse (spec 04 §3.3). The view maps each to its message
 * (`Mount.map`).
 */
import type * as Scene from "@effect-diagram/scene/Scene";
import * as Data from "effect/Data";
import { Mount } from "effect/ui";
import type * as Board from "../../Board.js";
interface Point {
    readonly x: number;
    readonly y: number;
    readonly pointer: number;
    /** When its event happened, on the Effect `Clock`, where the mount heard one: else the view stamps it as it sends. */
    readonly t?: number | undefined;
}
/** A point the browser merged into a move, at its own time on the Effect `Clock`. */
interface Coalesced {
    readonly x: number;
    readonly y: number;
    readonly t: number;
}
/** A move's point, and the points the browser merged into it before its own, in order, where it merged any. */
interface Moved extends Point {
    readonly coalesced?: ReadonlyArray<Coalesced> | undefined;
}
/**
 * What the gesture mount reports: a pointer's press, move, release or cancel at a point of the view (the drawing's
 * viewBox), at its event's time, a move with the points the browser merged into it; a wheel the board takes, its deltas at a point, with Control held (`ctrl`, as a trackpad's pinch comes) or
 * not, and Command (`meta`) apart from it; two fingers spread by a scale about a point; and the box's width with the
 * sizes its cards' hidden copies measured at.
 * @stability unstable
 */
export type Gesture = Data.TaggedEnum<{
    Down: Point;
    Move: Moved;
    Up: Point;
    Cancel: Point;
    Wheel: {
        readonly x: number;
        readonly y: number;
        readonly deltaX: number;
        readonly deltaY: number;
        readonly ctrl: boolean;
        readonly meta: boolean;
    };
    Pinch: {
        readonly x: number;
        readonly y: number;
        readonly scale: number;
    };
    Measured: {
        readonly width: number;
        readonly sizes: Readonly<Record<string, Board.Size>>;
    };
}>;
/**
 * The gestures' constructors, and `$match` over them.
 * @stability unstable
 */
export declare const Gesture: Data.TaggedEnum.Constructor<{
    readonly _tag: "Cancel";
    readonly x: number;
    readonly y: number;
    readonly pointer: number;
    readonly t?: number | undefined | undefined;
} | {
    readonly _tag: "Down";
    readonly x: number;
    readonly y: number;
    readonly pointer: number;
    readonly t?: number | undefined | undefined;
} | {
    readonly _tag: "Move";
    readonly coalesced?: readonly Coalesced[] | undefined;
    readonly x: number;
    readonly y: number;
    readonly pointer: number;
    readonly t?: number | undefined | undefined;
} | {
    readonly _tag: "Up";
    readonly x: number;
    readonly y: number;
    readonly pointer: number;
    readonly t?: number | undefined | undefined;
} | {
    readonly _tag: "Wheel";
    readonly x: number;
    readonly y: number;
    readonly deltaX: number;
    readonly deltaY: number;
    readonly ctrl: boolean;
    readonly meta: boolean;
} | {
    readonly _tag: "Pinch";
    readonly x: number;
    readonly y: number;
    readonly scale: number;
} | {
    readonly _tag: "Measured";
    readonly width: number;
    readonly sizes: Readonly<Record<string, Board.Size>>;
}>;
/**
 * The board's gestures: the pointer, the box's size and its cards' measured copies, the wheels the board takes by its
 * `wheelBehavior` (the args, followed as they change), and two fingers.
 * @stability experimental
 */
export declare const TrackGestures: Mount.Factory<{
    readonly wheelBehavior: "none" | "zoom" | "pan" | undefined;
}, {
    readonly _tag: "Cancel";
    readonly x: number;
    readonly y: number;
    readonly pointer: number;
    readonly t?: number | undefined | undefined;
} | {
    readonly _tag: "Down";
    readonly x: number;
    readonly y: number;
    readonly pointer: number;
    readonly t?: number | undefined | undefined;
} | {
    readonly _tag: "Move";
    readonly coalesced?: readonly Coalesced[] | undefined;
    readonly x: number;
    readonly y: number;
    readonly pointer: number;
    readonly t?: number | undefined | undefined;
} | {
    readonly _tag: "Up";
    readonly x: number;
    readonly y: number;
    readonly pointer: number;
    readonly t?: number | undefined | undefined;
} | {
    readonly _tag: "Wheel";
    readonly x: number;
    readonly y: number;
    readonly deltaX: number;
    readonly deltaY: number;
    readonly ctrl: boolean;
    readonly meta: boolean;
} | {
    readonly _tag: "Pinch";
    readonly x: number;
    readonly y: number;
    readonly scale: number;
} | {
    readonly _tag: "Measured";
    readonly width: number;
    readonly sizes: Readonly<Record<string, Board.Size>>;
}, unknown, never>;
/**
 * A point of the page (`clientX`, `clientY`) in an `svg`'s viewBox, drawn into its box with `xMidYMid meet`: one
 * scale, centred. An `svg` with no box or no viewBox reads every point as its origin.
 */
export declare const inViewBox: (svg: SVGSVGElement, cx: number, cy: number) => Scene.Point;
export {};
