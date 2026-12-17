/**
 * Plain cubic Bézier chains in the flat form every outline keeps: a start point, then six numbers a segment (two
 * handles and an end). Points and derivatives along them, a segment split, straight runs written as the cubics they
 * are, a chain closed, reversed, sampled, measured for its winding, and its ends' tangents and an end drawn back. No
 * Effect and no Schema: these run in hot loops.
 */
import type { Vec } from "./vec.js";
/** How far a quarter circle's cubic reaches toward its corner, as a share of the radius: 4(√2 − 1)/3, rounded. */
export declare const KAPPA = 0.5523;
/** How many whole cubic segments a flat chain holds. */
export declare const segmentsOf: (p: ArrayLike<number>) => number;
/** One coordinate of a cubic at `t` from its four control values (Bernstein form). */
export declare const bernstein: (b0: number, b1: number, b2: number, b3: number, t: number) => number;
/** The point and the derivative on segment `seg` of a flat chain at `t`. */
export declare const evalAt: (p: ArrayLike<number>, seg: number, t: number) => {
    readonly x: number;
    readonly y: number;
    readonly dx: number;
    readonly dy: number;
};
/** One cubic (eight numbers) split at `t` (de Casteljau): the part before and the part after. */
export declare const split: (c: ArrayLike<number>, t: number) => readonly [Array<number>, Array<number>];
/** Appends a straight segment to a flat chain, written as the cubic it is, its handles at the thirds. */
export declare const lineTo: (out: Array<number>, x: number, y: number) => void;
/** A closed chain with its closing segment written out: a straight one back to its start when it ends apart. */
export declare const closeExplicitly: (p: ReadonlyArray<number>) => ReadonlyArray<number>;
/** A chain run backwards: the same curve from its end to its start. */
export declare const reversed: (p: ReadonlyArray<number>) => ReadonlyArray<number>;
/** Twice the signed area of a chain's control polygon: its winding's sign (0 when it encloses nothing). */
export declare const signedArea: (p: ArrayLike<number>) => number;
/** A chain sampled as a polyline: `steps` points along each segment after its start (8 unless given). */
export declare const flatten: (p: ArrayLike<number>, steps?: number) => Array<number>;
/**
 * A chain's tangent at its end (`end`) or start, as a unit vector pointing out of the line: from the first control
 * point at least `minLength` from the end, walking back, so a handle on its endpoint still gives a direction; along x
 * when every point is closer.
 */
export declare const endTangent: (p: ArrayLike<number>, end: boolean, minLength?: number) => Vec;
/**
 * Moves a chain's end (`end`) or start by `d` back along its tangent, its handle with it, so a short curve drawn back
 * keeps its shape instead of kinking where the end passes its handle. In place.
 */
export declare const shortenEnd: (p: Array<number>, end: boolean, d: number) => void;
