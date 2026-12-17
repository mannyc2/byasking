import type * as Rational from "effect/Rational";
/** The time of frame `i`, in ns: `i × 10⁹ × denominator / numerator`, rounded once. */
export declare const frameNanos: (rate: Rational.Rational, i: number) => bigint;
/** The time of frame `i`, in ms, to the nanosecond: `i × 10⁹ × denominator / numerator` ns, rounded once. */
export declare const frameMillis: (rate: Rational.Rational, i: number) => number;
/** A time in ms on the nanosecond a `Duration` keeps: what the time reads as once it has been one. */
export declare const onNanos: (ms: number) => number;
/** One frame's length, in ms. */
export declare const frameLength: (rate: Rational.Rational) => number;
/** The first frame at or after `ms`: the frame that first shows what happens then. */
export declare const frameAtOrAfter: (rate: Rational.Rational, ms: number) => number;
/** The frame showing `ms`: the last frame at or before it. */
export declare const frameAt: (rate: Rational.Rational, ms: number) => number;
/** `ms` moved to the first frame at or after it. */
export declare const snap: (rate: Rational.Rational, ms: number) => number;
/** How many frames a film of `ms` has: every frame up to and including the one showing its end. */
export declare const frameCount: (rate: Rational.Rational, ms: number) => number;
