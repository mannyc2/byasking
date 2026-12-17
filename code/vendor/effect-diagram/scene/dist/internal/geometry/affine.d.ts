/**
 * Plain 2D affine maps in SVG order (`x' = a x + c y + e`, `y' = b x + d y + f`): composed, undone, applied to points
 * and flat point lists, built from a turn and a scale, and blended in polar form (each map taken apart into a turn, two
 * scales and a shear, `R(θ)·S`, by a QR decomposition), so a half turn stays a turn of the same area instead of
 * collapsing through a point, as averaging the six entries would. No Effect and no Schema: these run in hot loops.
 */
import type * as Scene from "../scene/sceneTypes.js";
type Matrix = Scene.Matrix;
type Point = Scene.Point;
/** The map that changes nothing. */
export declare const ID: Matrix;
/** `q` then `p`: the map that applies `q` first. */
export declare const times: (p: Matrix, q: Matrix) => Matrix;
/** The map's determinant: how it scales area (negative when it flips). */
export declare const det: (m: Matrix) => number;
/** The map undone; none when it flattens the plane, its determinant 0, too small, or not a number. */
export declare const invert: (m: Matrix) => Matrix | undefined;
/** The point `(x, y)` mapped; as it is when there is no map. */
export declare const applyXY: (m: Matrix | undefined, x: number, y: number) => Point;
/** A point mapped; as it is when there is no map. */
export declare const apply: (m: Matrix | undefined, p: Point) => Point;
/** A flat list of points (`x0, y0, x1, y1, …`) mapped, as a new list. */
export declare const mapFlat: (m: Matrix, points: ArrayLike<number>) => Array<number>;
/** The map that moves by `(dx, dy)`. */
export declare const translation: (dx: number, dy: number) => Matrix;
/** The map that turns by `rotate` degrees (clockwise on a screen whose y points down), scales by `scale`, then moves. */
export declare const similarity: (rotate: number, scale: number, x?: number, y?: number) => Matrix;
/** A map taken apart: its turn `r` (radians), its scales `sx` and `sy`, and its shear `sh`. */
export interface Polar {
    readonly r: number;
    readonly sx: number;
    readonly sy: number;
    readonly sh: number;
}
/** A map turned, scaled and sheared apart (QR); none when it flips or flattens. */
export declare const polar: (m: Matrix) => Polar | undefined;
/** A turn and its parts put back together, moved by `(tx, ty)`. */
export declare const fromPolar: (p: Polar, tx: number, ty: number) => Matrix;
/** A turn `d` (radians) taken the shortest way round: in (−π, π]. */
export declare const shortestTurn: (d: number) => number;
/** How two maps blend: in polar form unless `"matrix"` (each entry), turns the shortest way round unless `"literal"`. */
export interface MixOptions {
    readonly transform?: "polar" | "matrix" | undefined;
    readonly rotation?: "shortest" | "literal" | undefined;
}
/**
 * Two maps mixed at `t`, past either end too (the parallax of a layer nearer than the world is over 1): turned, scaled
 * and sheared apart, so a half turn stays a turn, and moved in a straight line. Exact at both ends. A map that flips
 * or flattens has no polar parts, so a mix with one blends the entries.
 */
export declare const mix: (x: Matrix, y: Matrix, t: number, options?: MixOptions) => Matrix;
export {};
