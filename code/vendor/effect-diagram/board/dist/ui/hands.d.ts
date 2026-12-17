/**
 * A browser's hands for `TestBoard`, where the test has a DOM (happy-dom's, a browser's): the view's gesture mount
 * (`TrackGestures`, with the args the view gave it) runs on a box of the hands' own, and each hand fires there the
 * pointer and wheel events Chrome fires for it, in Chrome's order, so the board gets what the mount makes of them and
 * nothing else. Recorded in headless Chrome 151 (m2's `ui-events.md`): a mouse goes to a point, to hover there or
 * before it presses there, in a move with no button held (`buttons` 0, `button` -1), a `pointerover` before it where it
 * comes onto the box; a press captures its pointer,
 * which shows at the next pointer event (`gotpointercapture`); each move while pressed holds the main button (`buttons`
 * 1, `button` -1), and lists the points the browser merged into it and then its own (`getCoalescedEvents`), each
 * stamped when it happened (`timeStamp`, on the page's clock); the release is a `pointerup` and at once a
 * `lostpointercapture`, and a `click` where nothing moved between. Control with a wheel is a `wheel` with `ctrlKey`,
 * Command with it one with `metaKey`, and a wheel with no key held, a mouse's or a trackpad's two fingers, one with
 * neither, its deltas across and down as given (`deltaX`, `deltaY`). A finger is a touch with its own pointer (the
 * first primary), its press fired at what the view drew under it (`drawnAt`), which says whether the page may take the
 * touch for its scroll (nothing there drawn with `touch-action:none`, as a part that moves is): its capture shows at
 * its first move, or at its lift; where the page may take it, the page's scroll does at its first move, and Chrome
 * fires a `pointercancel` at the page's (0, 0), the capture lost, and the finger off the screen, and nothing more of
 * it. Two fingers both press, then each move is one finger's at a time, and each lift is a `pointerup`, a
 * `lostpointercapture`, and the `pointerout` and `pointerleave` a finger fires as it leaves the screen. The box is
 * the view's size on the screen (its `getBoundingClientRect`), at the screen's (0, 0) till the page scrolls. The
 * page's scroll under a still mouse moves the box on the screen as far up and left as the page scrolled, and every
 * event after shows its point of the view so moved (`clientX`, `clientY`): Chrome fires `scroll` at the document, and
 * no move. Before the `scroll`, where the box has left the mouse, Chrome fires the box's `pointerout` and
 * `pointerleave`, and where the box has come under it, a `pointerover`; none while the mouse holds a press, which its
 * capture keeps on the box. Chrome fires more around these that the mount does not hear (a finger's `pointerover`, the
 * mouse's as it crosses what the view drew, the compatibility mouse and touch events, the box's focus on a press, with
 * no focus ring), and the hands leave them out.
 */
import type * as Scene from "@effect-diagram/scene/Scene";
import * as Effect from "effect/Effect";
import type * as Scope from "effect/Scope";
import { type Gesture } from "./board/gestures.js";
/**
 * The gesture mount's args as the view issues them on its box: the board's `wheelBehavior`.
 * @stability unstable
 */
export interface GestureArgs {
    readonly wheelBehavior: "zoom" | "pan" | "none" | undefined;
}
/**
 * An issued gesture mount's args, read as the mount reads them: a `wheelBehavior` it does not know is none given.
 * @stability unstable
 */
export declare const argsOf: (args: unknown) => GestureArgs;
/**
 * Whether the test has a DOM whose events a gesture mount hears: happy-dom's, or a browser's.
 * @stability unstable
 */
export declare const hasDom: () => boolean;
/**
 * A point the browser merged into a move, `before` ms before the move's own event: one its `getCoalescedEvents` lists.
 * @stability unstable
 */
export interface Merged {
    readonly at: Scene.Point;
    readonly before: number;
}
/**
 * The key a wheel is turned with: Control, as a trackpad's pinch comes, or Command, as a Mac's mouse or two-finger
 * scroll does with it held.
 * @stability unstable
 */
export type WheelKey = "Control" | "Command";
/**
 * A mouse's hands: each fires its gesture's events, as Chrome fires them, at a point of the view.
 * @stability unstable
 */
export interface Hands {
    /** A press and a release where it pressed. */
    readonly press: (at: Scene.Point) => Effect.Effect<void>;
    /** A press, the main button held. */
    readonly down: (at: Scene.Point) => Effect.Effect<void>;
    /** A move with the main button held, the points the browser merged into it (`merged`) listed before its own. */
    readonly move: (at: Scene.Point, merged?: ReadonlyArray<Merged>) => Effect.Effect<void>;
    /** The main button let go. */
    readonly up: (at: Scene.Point) => Effect.Effect<void>;
    /** The mouse moves to a point with no button held, a hover: nothing where it is there already. */
    readonly hover: (at: Scene.Point) => Effect.Effect<void>;
    /** Control with the wheel, or Command (`key`), `deltaY` px. */
    readonly wheel: (at: Scene.Point, deltaY: number, key?: WheelKey) => Effect.Effect<void>;
    /** The wheel with no key held, `by` px across (`x`) and down (`y`): a mouse's wheel, or a trackpad's two fingers. */
    readonly scroll: (at: Scene.Point, by: Scene.Point) => Effect.Effect<void>;
    /**
     * Two fingers spread `by` times about a point: pressed 100 px apart, the first above the point, then moved apart in
     * four moves each, the first finger and then the second, and lifted, the second first.
     */
    readonly pinch: (at: Scene.Point, by: number) => Effect.Effect<void>;
    /** A finger lands at a point, its press fired at what the view drew there. */
    readonly touchDown: (at: Scene.Point) => Effect.Effect<void>;
    /**
     * The finger moves, its capture shown first at its first move; where the page may take the touch, its scroll takes
     * it then, and Chrome cancels the pointer. Nothing once the page has taken it.
     */
    readonly touchMove: (at: Scene.Point) => Effect.Effect<void>;
    /** The finger lifts, its capture shown first where it never moved; nothing once the page has taken it. */
    readonly touchUp: (at: Scene.Point) => Effect.Effect<void>;
    /**
     * The page scrolls `by` px across (`x`) and down (`y`) under the still mouse: the box moves as far up and left on the
     * screen, and Chrome fires `scroll` at the document, after the box's `pointerout` and `pointerleave` where the box
     * has left the mouse, or a `pointerover` where it has come under it, the mouse holding no press. The mouse, where it
     * was on the screen, is over the view's point `by` further on.
     */
    readonly scrollPage: (by: Scene.Point) => Effect.Effect<void>;
}
/**
 * The hands' box, for the scope's life: the view's gesture mount runs on it with the args `args` reads, followed as
 * they change, and what it reports goes to `forward`, on the test's scheduler, which `TestHost.settle` drains.
 * `drawnAt` is the style the view drew its topmost mark at a point with, as a browser hits the drawing there, or
 * `undefined` over nothing: a finger's press is fired at an element in the box so drawn. `viewport` is the view's size
 * now, in view px: the box's on the screen.
 * @stability unstable
 */
export declare const make: (forward: (gesture: Gesture) => void, args: () => GestureArgs, drawnAt: (at: Scene.Point) => string | undefined, viewport: () => Scene.Size) => Effect.Effect<Hands, never, Scope.Scope>;
