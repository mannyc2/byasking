/**
 * Signals: values over time, pure and seekable. A signal has a length (`durationMs`, `duration`) and a value at every
 * time: `at` takes a `Duration.Input` (a number is ms) and parses it once; `sample` takes ms, for hot loops; `atFrame`
 * takes a whole frame and a rate (`Units.Fps`, exact as `[30000, 1001]`), its time worked out from the rate's integers so
 * nothing drifts. Outside its range a signal reads as its `Extrapolate` says: held (`clamp`, the default), carried on
 * (`extend`), wrapped (`wrap`) or the time itself (`identity`), Remotion's four.
 *
 * Numbers, points, colours (in OKLab), poses, keyframes, waves and a point along an outline; `computed` for one read
 * from others, lazily, a read of itself at a time it is being read at failing with `SignalError("Cycle")`. Signals
 * map, zip, delay, stretch, reverse, loop and slice; a combinator reads what it is built over, so its value outside
 * its range is that signal's, and carried on (`extend`) it reads that signal carried on. A curved signal carried on
 * goes on along its curve's end slope.
 *
 * @since 1.0.0
 * @stability unstable
 */
import * as Curve from "@effect-diagram/morph/Curve";
import type * as Look from "@effect-diagram/scene/Look";
import * as Scene from "@effect-diagram/scene/Scene";
import type * as Units from "@effect-diagram/scene/Units";
import type * as Duration from "effect/Duration";
import * as S from "./internal/motion/signal.js";
export { SignalError, TypeId } from "./internal/motion/signal.js";
export type { Extrapolate, Signal } from "./internal/motion/signal.js";
type Signal<A> = S.Signal<A>;
/**
 * A curve by name or as data (`Look.CurveSpec`), or a curve itself (`@effect-diagram/morph/Curve`); `linear` unless
 * given, so a signal carried on (`extend`) is a line.
 */
export type CurveInput = Look.CurveSpec | Curve.Curve;
/** Whether a value is a signal. Total: any value may be asked. */
export declare const isSignal: (u: unknown) => u is Signal<unknown>;
/** The same value for `duration` (0 unless given). */
export declare const constant: <A>(value: A, duration?: Duration.Input) => Signal<A>;
/** A number from `from` to `to` over `duration`, along `curve` (`linear` unless given). */
export declare const number: (from: number, to: number, options: {
    readonly duration: Duration.Input;
    readonly curve?: CurveInput | undefined;
}) => Signal<number>;
/** A point from `from` to `to` over `duration`, along `curve`. */
export declare const point: (from: Scene.Point, to: Scene.Point, options: {
    readonly duration: Duration.Input;
    readonly curve?: CurveInput | undefined;
}) => Signal<Scene.Point>;
/** A colour from `from` to `to` over `duration`, blended in OKLab (or OKLCH), along `curve`. */
export declare const color: (from: string, to: string, options: {
    readonly duration: Duration.Input;
    readonly curve?: CurveInput | undefined;
    readonly space?: "oklab" | "oklch" | undefined;
}) => Signal<string>;
/** Colours at shares of `duration` (`at` from 0 to 1), blended in OKLab between them; the first and last held. */
export declare const colorRamp: (stops: ReadonlyArray<{
    readonly at: number;
    readonly color: string;
}>, duration: Duration.Input) => Signal<string>;
/** A pose from `from` to `to` over `duration`: moves, scales, turns and skews blended, along `curve`. */
export declare const pose: (from: Scene.Pose, to: Scene.Pose, options: {
    readonly duration: Duration.Input;
    readonly curve?: CurveInput | undefined;
}) => Signal<Scene.Pose>;
/**
 * Values at shares of `duration` (`at` from 0 to 1), each reached along its own `curve` from the one before, blended
 * by `interpolate`; the first held before it and the last after.
 */
export declare const keyframes: <A>(frames: ReadonlyArray<{
    readonly at: number;
    readonly value: A;
    readonly curve?: CurveInput | undefined;
}>, options: {
    readonly duration: Duration.Input;
    readonly interpolate: (a: A, b: A, t: number) => A;
}) => Signal<A>;
/** A sine of `amplitude` (1) repeating every `period`, starting `phase` periods in; it lasts `duration` (a period). */
export declare const wave: (options: {
    readonly period: Duration.Input;
    readonly amplitude?: number | undefined;
    readonly phase?: number | undefined;
    readonly duration?: Duration.Input | undefined;
}) => Signal<number>;
/**
 * A point moving at even speed along an outline over `duration`, from share `from` (0) to share `to` (1) of its
 * length, along `curve`: where it is, its unit tangent and the tangent's angle in degrees.
 */
export declare const along: (outline: Scene.Outline, options: {
    readonly duration: Duration.Input;
    readonly from?: number | undefined;
    readonly to?: number | undefined;
    readonly curve?: CurveInput | undefined;
}) => Signal<{
    readonly point: Scene.Point;
    readonly tangent: Scene.Point;
    readonly angle: number;
}>;
/**
 * A signal read from others by `read`, lazily: nothing is read until it is. A read of itself at a time it is being
 * read at throws `SignalError("Cycle")`; a read of itself at another time (a recurrence) is fine.
 */
export declare const computed: <A>(duration: Duration.Input, read: (ms: number) => A) => Signal<A>;
/** Each value mapped; the same length. `map(map(s, f), g)` reads as `map(s, (a) => g(f(a)))`. */
export declare const map: {
    <A, B>(f: (a: A) => B): (self: Signal<A>) => Signal<B>;
    <A, B>(self: Signal<A>, f: (a: A) => B): Signal<B>;
};
/** Both values at each time, combined by `f`; as long as the longer. */
export declare const zipWith: {
    <A, B, C>(that: Signal<B>, f: (a: A, b: B) => C): (self: Signal<A>) => Signal<C>;
    <A, B, C>(self: Signal<A>, that: Signal<B>, f: (a: A, b: B) => C): Signal<C>;
};
/** Both values at each time, as a pair; as long as the longer. */
export declare const zip: {
    <B>(that: Signal<B>): <A>(self: Signal<A>) => Signal<readonly [A, B]>;
    <A, B>(self: Signal<A>, that: Signal<B>): Signal<readonly [A, B]>;
};
/** The same signal starting `by` later (earlier, when negative); longer (shorter) by as much. */
export declare const delay: {
    (by: Duration.Input): <A>(self: Signal<A>) => Signal<A>;
    <A>(self: Signal<A>, by: Duration.Input): Signal<A>;
};
/** The same signal played `factor` times as long (a factor that isn't a positive number keeps it as it is). */
export declare const stretch: {
    (factor: number): <A>(self: Signal<A>) => Signal<A>;
    <A>(self: Signal<A>, factor: number): Signal<A>;
};
/** The same signal backward: its value at `t` is the original's at `durationMs − t`. */
export declare const reverse: <A>(self: Signal<A>) => Signal<A>;
/**
 * The signal played `count` times (forever unless given), each time from its start; after the last, its end held.
 * A signal with no length holds its start.
 */
export declare const loop: {
    (count?: number | "infinite"): <A>(self: Signal<A>) => Signal<A>;
    <A>(self: Signal<A>, count?: number | "infinite"): Signal<A>;
};
/** The part of a signal from `from` to `to`, starting at 0; its ends held outside it. */
export declare const slice: {
    (from: Duration.Input, to: Duration.Input): <A>(self: Signal<A>) => Signal<A>;
    <A>(self: Signal<A>, from: Duration.Input, to: Duration.Input): Signal<A>;
};
/**
 * The signal read differently outside its range: before its start as `left` says and after its end as `right`
 * says, each kept as it was unless given. A combinator's value outside reads through what it is built over.
 */
export declare const extrapolate: {
    (options: {
        readonly left?: S.Extrapolate | undefined;
        readonly right?: S.Extrapolate | undefined;
    }): <A>(self: Signal<A>) => Signal<A>;
    <A>(self: Signal<A>, options: {
        readonly left?: S.Extrapolate | undefined;
        readonly right?: S.Extrapolate | undefined;
    }): Signal<A>;
};
/**
 * The value on frame `frame` (a whole number; rounded) at `fps`: at `frame × 1000 × den / num` ms, one division
 * of the rate's integers, so frame boundaries fall the same on every platform and nothing adds up to drift.
 */
export declare const atFrame: {
    (frame: number, fps: Units.Fps): <A>(self: Signal<A>) => A;
    <A>(self: Signal<A>, frame: number, fps: Units.Fps): A;
};
