/** A resumable computation: does at most `budget` units of plain work; returns its output when finished. */
export interface Run<Out> {
    step(budget: number): Out | undefined;
    readonly units: number;
    /** The best output so far, for progressive drawing. */
    peek?(): Out | undefined;
}
/**
 * Limits every run reads once. Untrusted input is capped before layout: past a cap, `too-large`. Effects read
 * `Budget`; pure functions take `{ budget }` and otherwise use `defaults`.
 */
export interface Limits {
    /** A cap on units of work; absent, derived from `maxParts`, so a model within `maxParts` never fails on units. */
    readonly maxUnits?: number | undefined;
    readonly sliceMs: number;
    readonly maxParts: number;
    readonly maxSource: number;
}
/** `Kernel.Budget`'s default. */
export declare const defaults: Limits;
/**
 * The limits with `maxUnits` filled in and sanitized to finite non-negative numbers (`maxUnits` rounded to an int).
 * Absent, `maxUnits` is `maxParts * (5_000 + 10 * maxParts)` (50 million at 2,000 parts).
 */
export declare const limits: (budget?: Partial<Limits>) => Limits & {
    readonly maxUnits: number;
};
/** A finished run. */
export declare const done: <Out>(value: Out) => Run<Out>;
/** A run from a step function over state (helper for engine authors). */
export declare const make: <S, Out>(options: {
    readonly init: () => S;
    readonly step: (state: S, budget: number) => {
        readonly units: number;
        readonly done?: Out | undefined;
    };
    readonly peek?: ((state: S) => Out | undefined) | undefined;
}) => Run<Out>;
/** Runs `self`, then feeds its output to `f` (fitting chains form attempts this way). */
export declare const flatMap: {
    <A, B>(f: (a: A) => Run<B>): (self: Run<A>) => Run<B>;
    <A, B>(self: Run<A>, f: (a: A) => Run<B>): Run<B>;
};
export declare const map: {
    <A, B>(f: (a: A) => B): (self: Run<A>) => Run<B>;
    <A, B>(self: Run<A>, f: (a: A) => B): Run<B>;
};
/** Steps several runs in turn and keeps the finished output with the lowest score (`NaN` normalized to `Infinity`). */
export declare const best: <Out>(runs: ReadonlyArray<Run<Out>>, score: (out: Out) => number) => Run<Out>;
/** Units spent past the cap. */
export interface Over {
    /** The units spent when the run stopped. */
    readonly over: number;
    /** The cap, `maxUnits`. */
    readonly max: number;
}
/**
 * Slices of about `sliceMs`: the units per slice adapt to how long the last slice took by `now`, the time in
 * milliseconds from any origin, finer than a millisecond (a slice's time is floored at 0.05 ms). Each call steps once
 * and returns the output, `Over` once the work passes `maxUnits`, or undefined to go on.
 */
export declare const slices: <Out>(run: Run<Out>, budget: Limits, now: () => number) => () => {
    readonly value: Out;
} | Over | undefined;
