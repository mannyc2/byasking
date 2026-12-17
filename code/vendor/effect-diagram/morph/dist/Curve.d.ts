/**
 * Curves: how a share of a motion's time becomes a share of its way. A `Curve` is executable: `sample(x)` gives the
 * share of the way at `x` of the time, and outside 0 to 1 it follows `Extrapolate` as Remotion's `interpolate` does
 * (`clamp` unless asked). A curve is made from its data (`fromSpec`, the `Look.CurveSpec` a look keeps) or written
 * here: a CSS Bezier, CSS `steps()`, a spring, or any function (`custom`).
 *
 * A spring curve is the spring itself from 0 to 1 over the motion's time, with what is left of it at the end taken out
 * along a smoothstep, flat at both ends: it lands on 1 exactly and starts at the spring's own velocity, with no kink.
 * A spring is written by its natural frequency (Hz) and damping ratio, or as physics writes it (stiffness, damping,
 * mass); `normalizeSpring` turns the one into the other exactly.
 *
 * @since 1.0.0
 */
import * as Look from "@effect-diagram/scene/Look";
import * as Inspectable from "effect/Inspectable";
import type * as Pipeable from "effect/Pipeable";
import type * as Schema from "effect/Schema";
/** A curve's brand: an own string key every curve carries. `isCurve` checks it. */
export declare const TypeId: "~effect-diagram/morph/Curve";
/** The type of a curve's brand. */
export type TypeId = typeof TypeId;
/**
 * What a curve gives outside 0 to 1, as Remotion's `interpolate` takes it: `clamp` holds the end's value, `extend`
 * carries on along the end's slope, `identity` gives `x` itself, and `wrap` starts the curve over.
 */
export type Extrapolate = "extend" | "clamp" | "identity" | "wrap";
/** A spring by its natural frequency (Hz) and damping ratio, or as physics writes it: stiffness, damping and mass. */
export type SpringConfig = {
    /** Its natural frequency, in Hz. */
    readonly frequency: number;
    /** Its damping ratio: under 1 it overshoots, 1 lands without passing, over 1 creeps in. */
    readonly damping: number;
    /** Its speed at the start, in shares of the way per second. */
    readonly velocity?: number | undefined;
} | {
    /** How hard it pulls toward its end, per unit of mass (k). */
    readonly stiffness: number;
    /** How much it is held back (c); its damping ratio is c / (2 √(k m)). */
    readonly damping: number;
    /** The mass it moves (1 unless given). */
    readonly mass?: number | undefined;
    /** Its speed at the start, in shares of the way per second. */
    readonly velocity?: number | undefined;
};
/** A curve as data: `Look.CurveSpec`, the form a look keeps. */
export type CurveSpec = Look.CurveSpec;
/** A spring as its natural frequency (Hz), damping ratio and start velocity, from either form of `SpringConfig`. */
export interface NormalizedSpring {
    /** Its natural frequency, in Hz. */
    readonly frequency: number;
    /** Its damping ratio. */
    readonly damping: number;
    /** Its speed at the start. */
    readonly velocity: number;
}
/** How `sample` extrapolates before 0 (`left`) and after 1 (`right`): `clamp` for each unless given. */
export interface ExtrapolateOptions {
    /** Before 0. */
    readonly left?: Extrapolate | undefined;
    /** After 1. */
    readonly right?: Extrapolate | undefined;
}
/** An executable curve. Pipeable and inspectable. */
export interface Curve extends Pipeable.Pipeable, Inspectable.Inspectable {
    /** The curve's brand. */
    readonly [TypeId]: TypeId;
    /** The data it was made from, or `Custom` when it was written as a function. */
    readonly spec: CurveSpec | {
        readonly _tag: "Custom";
    };
    /**
     * The share of the way at `x` of the time. A spring given in Hz or as physics runs over `durationMs` (1000 unless
     * given); outside 0 to 1 the curve follows `extrapolate`.
     */
    readonly sample: (x: number, durationMs?: number, extrapolate?: ExtrapolateOptions) => number;
}
/** Whether a value is a curve. Total: any value may be asked. */
export declare const isCurve: (u: unknown) => u is Curve;
/** A curve's data as a Schema: `Look.CurveSpecSchema`. */
export declare const SpecSchema: Schema.Codec<CurveSpec>;
/** The curve a curve's data names. */
export declare const fromSpec: (spec: CurveSpec) => Curve;
/** The curve that moves evenly. */
export declare const linear: Curve;
/** CSS's `ease`. */
export declare const ease: Curve;
/** CSS's `ease-in`. */
export declare const easeIn: Curve;
/** CSS's `ease-out`. */
export declare const easeOut: Curve;
/** CSS's `ease-in-out`, the curve a transition takes unless given one. */
export declare const easeInOut: Curve;
/** CSS's `cubic-bezier(x1, y1, x2, y2)`: each x from 0 to 1. */
export declare const bezier: (x1: number, y1: number, x2: number, y2: number) => Curve;
/**
 * A spring from 0 to 1 over the motion's time: `y(x) = 1 + s(x·T) − rest·(3x² − 2x³)`, so it starts at the spring's
 * own velocity (`y'(0) = T·v0`) and lands on 1 exactly.
 */
export declare const spring: (config: SpringConfig) => Curve;
/** CSS's `steps(count, jump)` (`"end"` unless given). */
export declare const steps: (count: number, jump?: "start" | "end" | "none" | "both") => Curve;
/** A curve of any function from a share of the time to a share of the way. */
export declare const custom: (sample: (x: number) => number) => Curve;
/**
 * A spring in either form as its natural frequency (Hz), damping ratio and velocity: physics' `{ stiffness: k,
 * damping: c, mass: m }` (m is 1 unless given) is `√(k/m) / 2π` Hz and `c / (2 √(k m))` exactly.
 */
export declare const normalizeSpring: (config: SpringConfig) => NormalizedSpring;
/** A curve reversed: `1 − c(1 − x)`, so an ease-in becomes an ease-out. */
export declare const reverse: (self: Curve) => Curve;
/** A curve out and back over 0 to 1: `c(1 − |2x − 1|)`, at its end halfway and back at its start at 1. */
export declare const mirror: (self: Curve) => Curve;
