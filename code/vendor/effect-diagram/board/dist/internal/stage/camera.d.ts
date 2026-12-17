/**
 * The stage's camera (`Stage.camera`, `CameraOptions`). The stage is given no viewport, so its camera is read the way
 * a drag reads `StartOptions.camera`: its `(x, y)` is the scene point at the view's `(0, 0)`, and a view point `p`
 * shows the scene point `(x, y) + p / zoom` (`Camera.unproject` over a 0 × 0 viewport). A wheel zooms about its point
 * (`wheelBehavior` "zoom", the default; also any wheel with Control, `ctrl`, as a trackpad's pinch comes, or with
 * Command, `meta`, unless the wheel does nothing), pans by its deltas ("pan"), or does nothing ("none"); a pinch zooms
 * by its `scale` about its point; `+` and `=` step up through `zoomSteps`, `-` down, and `0` goes back to zoom 1,
 * about the middle of the scene's room as the view shows it at zoom 1. Every zoom is anchored (the scene point under
 * the anchor stays under it) and kept within `minZoom` and `maxZoom`, which default to the steps' ends.
 */
import * as Camera from "@effect-diagram/scene/Camera";
import type * as Scene from "@effect-diagram/scene/Scene";
import type { CameraOptions, Input } from "./stageTypes.js";
/** The zoom steps the keys walk when the page gives none. */
export declare const ZOOM_STEPS: ReadonlyArray<number>;
/** The scene point a view point shows. */
export declare const toScene: (camera: Camera.Camera, at: Scene.Point) => Scene.Point;
/** The view point a scene point shows at. */
export declare const toView: (camera: Camera.Camera, at: Scene.Point) => Scene.Point;
/** The zoom steps in order, and the bounds every zoom is kept within. */
export interface Bounds {
    readonly steps: ReadonlyArray<number>;
    readonly min: number;
    readonly max: number;
}
/** The steps (each a zoom above 0), and the bounds: `minZoom` and `maxZoom` where given, else the steps' ends and 1. */
export declare const boundsOf: (options: CameraOptions | undefined) => Bounds;
/** `camera` zoomed by `factor` about `anchor` (view px), the zoom kept in bounds: the same camera where none changes. */
export declare const zoomed: (camera: Camera.Camera, factor: number, anchor: Scene.Point, bounds: Bounds) => Camera.Camera;
/** The next zoom step above `zoom` (or below), kept in bounds; `zoom` itself past the last step. */
export declare const stepFrom: (zoom: number, up: boolean, bounds: Bounds) => number;
/** The keys that move the camera. */
export type ZoomKey = "+" | "=" | "-" | "0";
/** Whether a key moves the camera. */
export declare const isZoomKey: (key: string) => key is ZoomKey;
/** An input that moves the camera: a wheel, with Control (`ctrl`) or Command (`meta`) held or not, a pinch or a key. */
export type CameraInput = Extract<Input, {
    readonly _tag: "Wheel" | "Pinch";
}> | {
    readonly _tag: "Key";
    readonly key: ZoomKey;
};
/**
 * The camera after a camera input, over a scene `room` px in size: the same camera where the input moves nothing. A
 * wheel zooms by `wheelZoom`: `2 ^ (-deltaY / 500)`, 500 px of wheel up doubling it, and with `ctrl`, a trackpad's
 * pinch, by `exp(-deltaY / 100)`, each wheel's capped at a plain wheel's zoom for 100 px or for its own delta. One with
 * `ctrl` or `meta` zooms under "pan" too.
 */
export declare const cameraAfter: (camera: Camera.Camera, input: CameraInput, room: Scene.Size, options: CameraOptions | undefined) => Camera.Camera;
