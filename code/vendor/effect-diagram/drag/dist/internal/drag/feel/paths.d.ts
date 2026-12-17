import { type Point } from "./space.js";
/** Points from `a` to `b` (not `a`, ending on `b`), `step` px apart or less. */
export declare const line: (a: Point, b: Point, step: number) => ReadonlyArray<Point>;
/** How far `p` lies from the segment from `a` to `b`, a step of a path. */
export declare const toSegment: (p: Point, a: Point, b: Point) => number;
/** A walk from `from` through each stop in turn, `step` px a sample. */
export declare const through: (from: Point, stops: ReadonlyArray<Point>, step: number) => ReadonlyArray<Point>;
/** The points in a seeded order. */
export declare const shuffle: <A>(random: () => number, xs: ReadonlyArray<A>) => ReadonlyArray<A>;
/** A box, in screen px. */
export interface Area {
    readonly x0: number;
    readonly y0: number;
    readonly x1: number;
    readonly y1: number;
}
/** The box around some points, `pad` px wider each way. */
export declare const around: (points: ReadonlyArray<Point>, pad: number) => Area;
/**
 * A flick: runs of 3 to 5 frames of 20 to 120 px each, every run turned 120° to 240° from the last (a reversal), kept
 * inside `area` (a frame that would leave it turns back toward the middle).
 */
export declare const flick: (random: () => number, from: Point, area: Area, frames: number) => ReadonlyArray<Point>;
/**
 * From the press `from` to `at`, the last sample a move of more than `jitter` px, so a match is made at `at` and the
 * drag's tremor is measured from there (drag-semantics §1: within `jitter` px of the press no sample matches): where
 * `at` lies within `jitter` px of the press, out `jitter + 1` px past it, away from the press (rightwards, at the press
 * itself), and back; else straight there, 6 px a sample.
 */
export declare const movedTo: (from: Point, at: Point, jitter: number) => ReadonlyArray<Point>;
/** `n` points uniform in the disk of radius `r` around `c` (each strictly less than `r` from it). */
export declare const tremor: (random: () => number, c: Point, r: number, n: number) => ReadonlyArray<Point>;
/** The middle of a set of points. */
export declare const middleOf: (points: ReadonlyArray<Point>) => Point;
