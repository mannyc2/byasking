import * as Scene from "@effect-diagram/scene/Scene";
import * as Array from "effect/Array";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import type { Join } from "./mix.js";
import { Box, Page, type Snapshot } from "./pageTypes.js";
import { type Actor, type Line, type Move, type Room, type Script, type ScriptError } from "./scriptTypes.js";
import { type CameraOptions, Fact, type Framing, type ScrollerOptions, View } from "./viewTypes.js";
/** A frame's size, in the page's px. */
export interface Size {
    readonly width: number;
    readonly height: number;
}
export declare const ms: (d: Duration.Input) => number;
export declare const positive: (n: number | undefined, otherwise: number) => number;
/** The smallest view that fits a box of the page into a frame's focus, padded, within the zoom limits. */
export declare const solve: (box: Box, frame: Size, framing?: Framing) => View;
/**
 * The part of the frame a view shows, in the frame's px, with the page scrolled by `scroll`: kept inside the picture,
 * and centred when it is wider than the picture.
 */
export declare const crop: (view: View, scroll: number, frame: Size) => Box;
/** The map from the frame to the screen that shows a view's crop: a scene's camera. */
export declare const matrix: (view: View, scroll: number, frame: Size) => Scene.Matrix;
/** Whether a box of the page shows inside an area of the screen (the whole frame unless given) under a view. */
export declare const shows: (view: View, scroll: number, frame: Size, box: Box, area?: Box) => boolean;
export declare const partBox: (snapshot: Snapshot, part: string) => Option.Option<Box>;
/** One move to a state, at a length that grows with how far it goes and gives down to nothing, or a cut. */
export declare const moveTo: <S>(from: S, to: S, room: Room, same: boolean, length: number, join: Join<S>) => Effect.Effect<Move<S>, ScriptError>;
/**
 * The camera as an actor: its states are views, solved from what a fact says to look at (some of the page's parts, a box,
 * the whole page), and its moves pan and zoom. The action and a follow need the lines it watches: `plan` reads them.
 */
export declare const camera: (framing?: Framing) => Actor<View, Fact>;
/** The view of some parts of the page, as a camera with this framing solves it: a film's first view. */
export declare const lookingAt: (parts: Array.NonEmptyReadonlyArray<string>, framing?: Framing) => Effect.Effect<View, ScriptError, Page>;
/**
 * Plans a film's camera: its shots directed against the lines it watches (the action at each landing, a follow a
 * frame at a time, the whole page where the page has scrolled to), planned as the camera's line from its opening
 * view, with a shake laid over it for every press with force. Its moments and Problems are at the shots written.
 */
export declare const plan: <R = never>(shots: Script<{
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
}>, options?: CameraOptions<R> | undefined) => Effect.Effect<Line<{
    readonly x: number;
    readonly y: number;
    readonly zoom: number;
}, never>, never, Page | R>;
/**
 * The page's scroll as an actor: its state is how far the page has scrolled (px from its top), a `Scrolled` fact the
 * scroll that shows its part, and its move a scroll along its curve, for longer the farther it goes.
 */
export declare const scroller: (options?: ScrollerOptions) => Actor<number>;
/** The page at its top: a scroll's first state. */
export declare const top = 0;
