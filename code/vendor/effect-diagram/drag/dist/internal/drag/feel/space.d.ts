/**
 * The laws' geometry: points, the seeded generator, the screen a law drags on at a zoom, and marks as drawn: their
 * boxes, how much of each shows, and their colours. Plain.
 */
import * as Camera from "@effect-diagram/scene/Camera";
import * as Scene from "@effect-diagram/scene/Scene";
import * as Option from "effect/Option";
import type * as Drag from "../../../Drag.js";
import type { Driver } from "./driver.js";
/** A point, in a scene's space or on the screen. */
export type Point = Scene.Point;
/** The distance between two points. */
export declare const hyp: (a: Point, b: Point) => number;
/** The point a share `t` of the way from `a` to `b`. */
export declare const lerp: (a: Point, b: Point, t: number) => Point;
/** A point moved by `d` in direction `angle` (radians). */
export declare const toward: (p: Point, angle: number, d: number) => Point;
/** A seeded generator of numbers in [0, 1) (mulberry32): the same seed, the same paths (T1). */
export declare const rng: (seed: number) => () => number;
/**
 * The camera a law drags through at a zoom: looking at the scene's origin, unturned. A law reads it with a viewport of
 * no size (drag-semantics §7: with `Camera.identity`, screen and scene agree), so a screen point is the scene point
 * times the zoom, and every feel distance in screen px is that many over the zoom in the scene.
 */
export declare const cameraAt: (zoom: number) => Camera.Camera;
/** Where a scene point shows on the screen at a zoom. */
export declare const toScreen: (zoom: number, p: Point) => Point;
/** The scene point under a screen point at a zoom. */
export declare const toScene: (zoom: number, p: Point) => Point;
/** A box. */
export type Box = Scene.Box;
/**
 * A mark's box as drawn, in the scene's space: its outline through its whole map (its transform, its pose, its groups'
 * and the camera's) applied once, as the engine places a part's main mark (`Drag.mainMarks`). A mark no group, pose or
 * camera places, a copy so placed among them, is drawn by its own transform alone.
 */
export declare const boxOf: (scene: Scene.Scene, mark: Scene.Mark) => Box;
/** A mark as a law compares it: its box as drawn and how much of it shows. */
export interface Drawn {
    readonly box: Box;
    readonly opacity: number;
    readonly part: string | undefined;
}
/** Every mark of a scene as drawn, by its id (cached per immutable scene). */
export declare const drawnOf: (scene: Scene.Scene) => ReadonlyMap<string, Drawn>;
/** How far a box moved, in its space: the largest move of any of its edges. */
export declare const boxMove: (a: Box, b: Box) => number;
/**
 * How much a mark changed between two drawings, in screen px: its box's move at the zoom, or its opacity's change with
 * a whole fade counted as `fade` px (the scene's diagonal: a fade as slow as crossing the scene). A mark one drawing
 * lacks counts as faded out there.
 */
export declare const markChange: (a: Drawn | undefined, b: Drawn | undefined, zoom: number, fade: number) => number;
/** The mark that changed most between two drawings, leaving out the marks `skip` passes: its id and change. */
export declare const mostChanged: (a: ReadonlyMap<string, Drawn>, b: ReadonlyMap<string, Drawn>, zoom: number, fade: number, skip?: (id: string) => boolean) => {
    readonly id: string;
    readonly change: number;
};
/**
 * A fill or a stroke as a law compares it: drawing nothing, none named or `none` (`undefined`); what it cannot read as
 * a colour, a gradient or a value no colour parses as (`"unread"`); else its colour in each palette, light then dark,
 * as one sees it: OKLab with okhsl's lightness (`lightness`), premultiplied by its alpha as `between` mixes colours,
 * that alpha last.
 */
export type Tint = undefined | "unread" | ReadonlyArray<readonly [L: number, a: number, b: number, alpha: number]>;
/** Each mark's fill and stroke as drawn (`Tint`), and how much of the mark shows (its opacity), by its id. */
export type Colours = ReadonlyMap<string, readonly [fill: Tint, stroke: Tint, shows: number]>;
/** Every mark's colours as drawn (`Colours`), a token read through each of the scene's palettes (cached per scene). */
export declare const coloursOf: (scene: Scene.Scene) => Colours;
/**
 * The mark whose fill or stroke changed most between two drawings, in screen px: its move as `tintMove` reads it, by
 * as much of the mark as shows (the more of its two opacities; a change of opacity is `mostChanged`'s, as `between`
 * mixes it apart from the colours), a whole change counted as `fade` px, as a whole fade is. A mark one drawing lacks
 * is `mostChanged`'s.
 */
export declare const mostRepainted: (a: Colours, b: Colours, fade: number) => {
    readonly id: string;
    readonly change: number;
};
/**
 * The mark whose fill or stroke changed furthest past what it is allowed between two drawings, in screen px, read as
 * `mostRepainted` reads a change: `paced` px, and half a px or, where more, what both drawings' rounding as written
 * may move it (`roundings`), a whole change counted as `fade` px. Where none passes, the one that changed most.
 */
export declare const repaintedPast: (a: Scene.Scene, b: Scene.Scene, fade: number, paced: number) => {
    readonly id: string;
    readonly change: number;
    readonly allowed: number;
};
/** The marks that draw a part (its own and those that show it), by id. */
export declare const partMarks: (scene: Scene.Scene, part: string) => ReadonlySet<string>;
/** Where a press falls on its part's main mark: `(u, v)` across and down its box. */
export interface Grip {
    readonly u: number;
    readonly v: number;
}
/** The point `(u, v)` across and down a box. */
export declare const atGrip: (box: Box, grip: Grip) => Point;
/**
 * Where a grab sits on the part keyed `part` in a scene, by the engine's own rule (`Drag.grabPoint`: a line's end, or
 * that point of its main mark's box); none when the scene does not draw the part.
 */
export declare const gripIn: (driver: Driver, scene: Scene.Scene, part: string, grab: Drag.Grab) => Option.Option<Point>;
/**
 * The key the held part goes by once `action` is shown from `state`, the state it applies to: the target's word for
 * it, by the grab (a line's moved end).
 */
export declare const heldKey: <S, A, R, E>(target: Drag.Target<S, A, R, E>, part: string, grab: Drag.Grab, shown: Option.Option<A>, state: S) => string;
