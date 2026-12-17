import * as Option from "effect/Option";
import * as Schema_ from "effect/Schema";
import type { Box, Matrix, Outline, Placement, Point } from "./internal/scene/sceneTypes.js";
import type { Size } from "./Scene.js";
export type { 
/** Where a drawing sits in another space: origin, scale, then a clockwise turn in degrees about the origin. */
Placement } from "./internal/scene/sceneTypes.js";
/** A camera's brand: an own string key every camera carries, so a spread keeps it. `isCamera` checks it. */
export declare const TypeId: "~effect-diagram/scene/Camera";
/** The type of a camera's brand. */
export type TypeId = typeof TypeId;
/** A camera: the world point at the middle of the viewport, its zoom, and its clockwise turn in degrees. */
export interface Camera {
    /** The camera's brand. */
    readonly [TypeId]: TypeId;
    /** The world x at the middle of the viewport. */
    readonly x: number;
    /** The world y at the middle of the viewport. */
    readonly y: number;
    /** Screen px per world px, above 0. */
    readonly zoom: number;
    /** Its clockwise turn, in degrees. */
    readonly rotate: number;
}
/** How `fitBox` frames a box: the room it leaves, the zoom it keeps within, and whether the box fits whole. */
export interface FitCameraOptions {
    /** Room around the box, in screen px (24). */
    readonly padding?: number | undefined;
    /** The least zoom (0.1). */
    readonly minZoom?: number | undefined;
    /** The most zoom (8). */
    readonly maxZoom?: number | undefined;
    /** `"contain"` shows the whole box (the default); `"cover"` fills the viewport with it. */
    readonly fit?: "contain" | "cover" | undefined;
}
/** How `interpolate` flies between two cameras. */
export interface InterpolateOptions {
    /** `"van-wijk-nuij"`, zooming out to pan and in again (the default), or `"log-zoom"`, the zoom's log moving evenly. */
    readonly mode?: "van-wijk-nuij" | "log-zoom" | undefined;
    /** How far a van Wijk–Nuij flight zooms out to pan: its ρ (1.42). */
    readonly rho?: number | undefined;
    /** The screen width in px the flight is planned for, which sets how far a pan counts against a zoom (1000). */
    readonly span?: number | undefined;
}
/** Whether a value is a camera: it carries the camera brand. Total: any value may be asked. */
export declare const isCamera: (u: unknown) => u is Camera;
/** A camera as data: decoding checks finite numbers and a zoom above 0 and brands it; encoding leaves the brand out. */
export declare const Schema: Schema_.Codec<Camera, unknown>;
/** A camera at the given point, zoom and turn: the origin, 1 and 0 when not given. */
export declare const make: (options?: {
    readonly x?: number | undefined;
    readonly y?: number | undefined;
    readonly zoom?: number | undefined;
    readonly rotate?: number | undefined;
}) => Camera;
/** The camera that changes nothing: the origin at the middle, zoom 1, no turn. */
export declare const identity: Camera;
/** The camera that frames a world box in a viewport of the given size, centred, unturned. */
export declare const fitBox: (box: Box, viewport: Size, options?: FitCameraOptions) => Camera;
/** The camera moved by a world distance. Subject first, or piped. */
export declare const panBy: {
    (delta: Point): (self: Camera) => Camera;
    (self: Camera, delta: Point): Camera;
};
/** Where a world point shows on the screen of a viewport of the given size. */
export declare const project: (camera: Camera, viewport: Size, world: Point) => Point;
/** The world point that shows at a screen point; none when the camera's zoom is not a finite number above 0. */
export declare const unproject: (camera: Camera, viewport: Size, screen: Point) => Option.Option<Point>;
/**
 * The camera zoomed by `factor` about a screen point, which keeps showing the same world point. A factor that is not
 * a finite number above 0 leaves the camera as it is. Subject first, or piped.
 */
export declare const zoomAt: {
    (factor: number, anchorScreen: Point, viewport: Size): (self: Camera) => Camera;
    (self: Camera, factor: number, anchorScreen: Point, viewport: Size): Camera;
};
/**
 * Two cameras, or two placements, as one: a drawing placed at `inner` inside a drawing placed at `outer`; a view
 * through `inner` seen through `outer`. Subject (the outer one) first, or piped.
 */
export declare const compose: {
    (inner: Camera): (outer: Camera) => Camera;
    (inner: Placement): (outer: Placement) => Placement;
    (outer: Camera, inner: Camera): Camera;
    (outer: Placement, inner: Placement): Placement;
};
/** A drawing's point, or outline (R-CHAR-17), in the space a placement maps it into (R-CHAR-03). */
export declare const toSpace: {
    (point: Point): (placement: Placement) => Point;
    (outline: Outline): (placement: Placement) => Outline;
    (placement: Placement, point: Point): Point;
    (placement: Placement, outline: Outline): Outline;
};
/** A point of the space a placement maps into, back in the drawing's own space; the origin when its scale is 0. */
export declare const fromSpace: {
    (point: Point): (placement: Placement) => Point;
    (placement: Placement, point: Point): Point;
};
/** The SVG map (`x' = a x + c y + e`, `y' = b x + d y + f`) a camera makes in a viewport of the given size. */
export declare const toMatrix: (camera: Camera, viewport: Size) => Matrix;
/**
 * The camera a share `t` of the way from one to another (`from` at 0 and before, `to` at 1 and after): along van
 * Wijk and Nuij's path, which zooms out to pan and in again so the flight feels shortest, or with the zoom's logarithm
 * moving evenly (`"log-zoom"`), so the zoom seems to go at one speed; the log-zoom too where the flight's numbers
 * overflow (views past 1e150 px wide). The turn moves evenly.
 */
export declare const interpolate: (from: Camera, to: Camera, t: number, options?: InterpolateOptions) => Camera;
