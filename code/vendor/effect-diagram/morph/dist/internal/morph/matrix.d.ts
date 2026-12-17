/**
 * Transforms blended in polar form: each map is taken apart into a turn, two scales and a shear (`R(θ)·S`, by a QR
 * decomposition), the turns unwrapped about an anchor's (the shortest way round unless asked otherwise), each part
 * averaged by weight, and the map put back together; the shift moves in a straight line. A half turn stays a turn of
 * the same area instead of collapsing through a point, as averaging the six entries would. A map that flips or
 * flattens has no such parts, so a blend with one averages the entries. Plain.
 */
import * as Geometry from "@effect-diagram/scene/Geometry";
import type * as Scene from "@effect-diagram/scene/Scene";
type Matrix = Scene.Matrix;
/** The map that changes nothing. */
export declare const ID: Matrix;
/** How transforms blend: polar unless `"matrix"`, turns the shortest way round unless `"literal"`, about `anchor`. */
export interface TransformOptions extends Geometry.MixOptions {
    readonly anchor?: number | undefined;
}
/**
 * Any number of transforms blended by weight (weights scaled to sum to one; the first transform when they sum to
 * none). Two blend exactly as `mix` blends them.
 */
export declare const blendMatrices: (ms: ReadonlyArray<Matrix>, ws: ReadonlyArray<number>, options?: TransformOptions) => Matrix;
/**
 * Two transforms mixed at `t`, past either end too (the parallax of a layer nearer than the world is over 1): turned,
 * scaled and sheared apart, so a half turn stays a turn, and moved in a straight line. Exact at both ends.
 */
export declare const mix: (x: Matrix, y: Matrix, t: number, options?: TransformOptions) => Matrix;
export {};
