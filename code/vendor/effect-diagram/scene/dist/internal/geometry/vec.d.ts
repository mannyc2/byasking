/**
 * Plain 2D vectors: angles in degrees and radians, a blend of two numbers exact at both ends, distances, and a unit
 * direction that stays a direction when the vector is none. No Effect and no Schema: these run in hot loops.
 */
/** A point or a direction as a pair: the form flat point lists are read in. */
export type Vec = readonly [x: number, y: number];
/** Degrees as radians. */
export declare const rad: (deg: number) => number;
/** Radians as degrees. */
export declare const deg: (rad: number) => number;
/** `a` blended toward `b` by `t`: exact at both ends (`lerp(a, b, 1) === b` for every finite pair), past them too. */
export declare const lerp: (a: number, b: number, t: number) => number;
/** How far apart two points are. */
export declare const dist: (ax: number, ay: number, bx: number, by: number) => number;
/** The vector `(x, y)` scaled to length 1; `fallback` (along x) when it has no length or is not a number. */
export declare const unit: (x: number, y: number, fallback?: Vec) => Vec;
