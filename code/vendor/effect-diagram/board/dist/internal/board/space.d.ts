/**
 * Where the board's view px fall on its scene. The board's camera centres a viewport, the box of the scene on screen
 * (a view px is a scene unit at zoom 1, as the view's viewBox draws them): its `(x, y)` is the scene point at the
 * viewport's middle. Until the page moves it, the camera frames the drawing as drawn (`home`) and follows it as it
 * changes, so a sample's px are the scene's own. A drag reads the same camera with its point at the viewport's
 * `(0, 0)` (`Drag.StartOptions.camera`, the drag semantics' point 7), and keeps the one of its press. Plain.
 */
import * as Camera from "@effect-diagram/scene/Camera";
import type * as Scene from "@effect-diagram/scene/Scene";
/** How far a press moves before it drags, in the view's px: the board's input, its cast and its pointer chart's. */
export declare const SLOP = 3;
/** Whether the pointer has left the press point by more than the slop, in the view's px. */
export declare const past: (at: Scene.Point, from: Scene.Point) => boolean;
/** The viewport the board's camera centres: the box of the scene on screen. */
export declare const viewportOf: (scene: Scene.Scene) => Scene.Size;
/** The camera that frames a scene as drawn: the scene's middle at the viewport's, zoom 1, unturned. */
export declare const home: (scene: Scene.Scene) => Camera.Camera;
/** Whether a camera frames the scene as drawn (`home`). */
export declare const atHome: (camera: Camera.Camera, scene: Scene.Scene) => boolean;
/**
 * The board's camera as a drag reads it: its point the scene point at the viewport's `(0, 0)`, its zoom and turn kept.
 * A camera with no zoom to read through is read as `home`.
 */
export declare const dragCamera: (camera: Camera.Camera, scene: Scene.Scene) => Camera.Camera;
/**
 * A drag's camera (`dragCamera`) as the board's again: its point the scene point at the viewport's middle, its zoom and
 * turn kept. A camera with no zoom to read through is read as `home`.
 */
export declare const centred: (drag: Camera.Camera, scene: Scene.Scene) => Camera.Camera;
/** The scene point a view px shows through a drag's camera (`dragCamera`). */
export declare const sceneAt: (drag: Camera.Camera, at: Scene.Point) => Scene.Point;
/** Where a scene point shows in the view's px through a drag's camera (`dragCamera`). */
export declare const screenAt: (drag: Camera.Camera, point: Scene.Point) => Scene.Point;
/** The scene point a view px shows on a board: its camera centring the scene on screen. */
export declare const toScene: (s: {
    readonly camera: Camera.Camera;
    readonly scene: Scene.Scene;
}, at: Scene.Point) => Scene.Point;
/** Where a scene point shows in a board's view px: its camera centring the scene on screen. */
export declare const toScreen: (s: {
    readonly camera: Camera.Camera;
    readonly scene: Scene.Scene;
}, point: Scene.Point) => Scene.Point;
