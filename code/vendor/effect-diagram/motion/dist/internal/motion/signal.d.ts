/**
 * A signal's core: a value for every time, its length in ms, and how it reads before its start and after its end
 * (`Extrapolate`). Times come in as `Duration.Input` once, at the edge (`msOf`), and are plain ms inside; frame
 * times come from a rate's integers each time (`frameTime`), never by adding up frame lengths.
 */
import * as Units from "@effect-diagram/scene/Units";
import * as Duration from "effect/Duration";
import type * as Inspectable from "effect/Inspectable";
import type * as Pipeable from "effect/Pipeable";
import * as Schema from "effect/Schema";
export declare const TypeId: "~effect-diagram/motion/Signal";
export type TypeId = typeof TypeId;
/**
 * How a signal reads outside `[0, durationMs]` (Remotion's four): `clamp` holds the edge's value, `extend` keeps
 * reading its formula past the edge, `wrap` reads it again from the other end, and `identity` gives the time itself
 * in ms (a number signal's; any other holds the edge, as `clamp`).
 */
export type Extrapolate = "extend" | "clamp" | "identity" | "wrap";
/** How a signal reads outside its range as it keeps it: a mode, or (a combinator's own) through what it is built over. */
export type Mode = Extrapolate | "through";
declare const SignalError_base: Schema.Class<SignalError, Schema.TaggedStruct<"SignalError", {
    readonly reason: Schema.Literals<readonly ["Cycle", "InvalidDuration", "InvalidFps"]>;
    readonly detail: Schema.optionalKey<Schema.String>;
}>, import("effect/Cause").YieldableError & {
    readonly "~effect-diagram/motion/SignalError": unique symbol;
}>;
/** A signal that can't be read: a `computed` read again at a time it is being read at, or a time or rate that isn't. */
export declare class SignalError extends /*#__PURE__*/ SignalError_base {
}
/** A value over time: pure, seekable, `Pipeable` and `Inspectable`. */
export interface Signal<out A> extends Pipeable.Pipeable, Inspectable.Inspectable {
    readonly [TypeId]: TypeId;
    /** Its length in ms. */
    readonly durationMs: number;
    /** Its length. */
    readonly duration: Duration.Duration;
    /** The value at a time (`Duration.Input`: a number is ms), parsed once here. */
    readonly at: (time: Duration.Input) => A;
    /** The value at `ms`: the kernel `at` parses into, for hot loops. */
    readonly sample: (ms: number) => A;
}
/** A signal with what it reads inside its range and how it reads outside. */
export interface Impl<A> extends Signal<A> {
    readonly raw: (ms: number) => A;
    /** Its formula carried on past its range (`extend`): a combinator's reads what it is built over carried on too. */
    readonly extended: (ms: number) => A;
    readonly left: Mode;
    readonly right: Mode;
}
/** A time in ms from a `Duration.Input`, checked for its kind, or a `SignalError("InvalidDuration")` thrown. */
export declare const msOf: (input: Duration.Input, kind?: Units.DurationKind) => number;
/** A rate as its integers, checked: a `SignalError("InvalidFps")` thrown for one that isn't a positive rate. */
export declare const rateOf: (fps: Units.Fps) => Units.Fps;
/** `Units.frameTime` at a rate checked first (`rateOf`). */
export declare const frameTime: (i: number, fps: Units.Fps) => number;
/** `Units.frameCount` at a rate checked first (`rateOf`). */
export declare const frameCount: (durationMs: number, fps: Units.Fps) => number;
/**
 * A signal of `durationMs` reading `raw` inside its range, `left` before it and `right` after it; `extended` past it
 * when carried on (`raw` itself unless given).
 */
export declare const make: <A>(durationMs: number, raw: (ms: number) => A, left?: Mode, right?: Mode, extended?: (ms: number) => A) => Impl<A>;
/** Whether a value is a signal. Total: any value may be asked. */
export declare const isSignal: (u: unknown) => u is Signal<unknown>;
/** A signal's own reading and extrapolation: a signal not made here reads through its `sample`. */
export declare const implOf: <A>(self: Signal<A>) => Impl<A>;
/** A signal read past its range as carried on (`extend`): its formula, a combinator's through its sources'. */
export declare const extendedOf: <A>(self: Signal<A>) => (ms: number) => A;
export {};
