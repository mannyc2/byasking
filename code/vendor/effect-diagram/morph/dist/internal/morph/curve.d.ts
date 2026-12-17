/**
 * The numbers under every curve: a value moves as `a·(1 − t) + b·t`, which lands on `b` exactly; a damped spring in
 * closed form; CSS's cubic Bezier and `steps()`; and the sprung curve, a spring from 0 to 1 that lands on 1 with what
 * is left of it taken out along a smoothstep, so its start keeps the spring's own velocity. Plain.
 */
import type * as Look from "@effect-diagram/scene/Look";
/** Exact at both ends: `lerp(a, b, 1) === b` for every finite pair. */
export declare const lerp: (a: number, b: number, t: number) => number;
/** A share held to 0 to 1. */
export declare const clamp01: (x: number) => number;
/** A time or rate an option gave: at least 0 when finite, else `fallback`. */
export declare const nonNeg: (x: number | undefined, fallback: number) => number;
/** The offset from the target and the velocity `t` s later, for natural frequency `w` (rad/s) and damping ratio `z`. */
export declare const springStep: (x0: number, v0: number, w: number, z: number, t: number) => readonly [number, number];
/** CSS cubic-bezier timing: x(s) solved by bisection, monotone for control points in [0, 1]. */
export declare const bezier: ([x1, y1, x2, y2]: readonly [number, number, number, number]) => (x: number) => number;
/** The `"spring"` curve: a critically damped settle from 0 to 1 that lands on 1. */
export declare const settle: (x: number) => number;
/**
 * A spring from 0 to 1 over `span` (its time in its own unit), starting at `v0` per unit: `1 + s(x·T) − rest·h(x)`,
 * what is left of it at the end (`rest`) taken out along the smoothstep `h`, flat at both ends. So `y(1)` is 1
 * exactly and `y'(0)` is the spring's own `T·v0`: no kink at the start.
 */
export declare const sprung: (z: number, w: number, v0: number, span: number) => (x: number) => number;
/** CSS's `steps(count, jump)`: a jump at the start is taken at 0 itself. */
export declare const stepped: (count: number, jump?: "start" | "end" | "none" | "both") => (x: number) => number;
/** The named Beziers, as CSS writes them. */
export declare const BEZIERS: {
    readonly ease: readonly [0.25, 0.1, 0.25, 1];
    readonly "ease-in": readonly [0.42, 0, 1, 1];
    readonly "ease-out": readonly [0, 0, 0.58, 1];
    readonly "ease-in-out": readonly [0.42, 0, 0.58, 1];
    readonly overshoot: readonly [0.34, 1.56, 0.64, 1];
    readonly anticipate: readonly [0.6, -0.5, 0.25, 1];
};
/** The named springs, in their own time (the whole motion is 1): damping ratio and natural frequency. */
export declare const SPRINGS: {
    readonly snappy: readonly [0.82, 16];
    readonly bouncy: readonly [0.35, 18];
    readonly gentle: readonly [1, 6.5];
};
/** Whether a curve is a spring (a live timeline carries a spring's velocity through an interruption). */
export declare const isSpring: (c: Look.CurveSpec | undefined) => boolean;
/** A spring given in either form as natural frequency (rad/s), damping ratio and start velocity. */
export declare const physical: (c: {
    readonly stiffness: number;
    readonly damping: number;
    readonly mass?: number | undefined;
} | {
    readonly frequency: number;
    readonly damping: number;
}, velocity: number | undefined) => {
    readonly w: number;
    readonly z: number;
    readonly v: number;
};
/**
 * The function a curve names, from a share of the time to a share of the way (`ease-in-out` unless given); a spring
 * given in Hz or as physics runs over `duration` ms.
 */
export declare const curveOf: (c: Look.CurveSpec | undefined, duration: number) => (x: number) => number;
