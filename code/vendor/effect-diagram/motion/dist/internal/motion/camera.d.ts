/**
 * Cameras and frames: a scene of any size held to a fixed frame by the frame's fit, and a camera that frames a box
 * into a frame's safe box (the whole scene, without one), its zoom kept within limits, turned about the frame's
 * middle. One map for the scene (`scene.camera`), never one per mark: a group pinned to the viewport stays put. Pure.
 */
import * as Camera from "@effect-diagram/scene/Camera";
import type * as Scene from "@effect-diagram/scene/Scene";
import * as Viewport from "@effect-diagram/scene/Viewport";
type Box = Scene.Box;
type Matrix = Scene.Matrix;
export declare const ID: Matrix;
/** What a camera frames: a box (where it is drawn before this camera), how far it turns, and the zoom it keeps to. */
export interface View {
    readonly box: Box;
    readonly rotate: number;
    readonly minZoom: number;
    readonly maxZoom: number;
}
export declare const whole: (scene: Scene.Scene) => Box;
/**
 * A scene held to a frame: the frame's size, the scene scaled by the frame's fit (whole inside it, filling it, or as
 * it is) and centred, through its camera. `home` is where the scene's own box lands.
 */
export declare const framed: (scene: Scene.Scene, frame: Viewport.Viewport) => {
    readonly scene: Scene.Scene;
    readonly home: Box;
};
/** Where a camera frames into: the frame's safe box; none without a frame, for the whole scene. */
export declare const intoOf: (frame: Viewport.Viewport | undefined) => Box | undefined;
/** How a camera flies from one view to the next when it does not mix the boxes: `Camera.interpolate`'s path. */
export interface Flight {
    readonly mode: NonNullable<Camera.InterpolateOptions["mode"]>;
    readonly rho?: number | undefined;
}
/**
 * The scene through a camera `p` of the way from view `a` to view `b` that frames into `into` (the whole scene when
 * none): as big as fits, held to `a`'s zoom limits where it starts and `b`'s where it ends, centred and turned about its middle; the scene itself
 * when that moves nothing. The box and the turn are lerped unless a `flight` is given: then the camera flies from one
 * aim to the other along `Camera.interpolate`'s path (van Wijk and Nuij's, zooming out to pan, or the zoom's log
 * moving evenly), planned for the frame's width. Every frame of a move: no view is made.
 */
export declare const shoot: (scene: Scene.Scene, a: View, b: View, p: number, into: Box | undefined, flight?: Flight) => Scene.Scene;
/** A box through a map, as the box around its four corners. */
export declare const mapped: (b: Box, m: Matrix | undefined) => Box;
export {};
