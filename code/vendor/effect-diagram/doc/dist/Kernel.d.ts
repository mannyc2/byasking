import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Stream from "effect/Stream";
import * as Plain from "./internal/run/run.js";
import * as Problem from "./Problem.js";
export type { Limits, Over, Run } from "./internal/run/run.js";
declare const Budget_base: Context.Reference<Plain.Limits>;
export declare class Budget extends /*#__PURE__*/ Budget_base {
}
/**
 * A budget with every limit filled in and made finite and non-negative, `maxUnits` a whole number: absent, it is
 * `maxParts * (5_000 + 10 * maxParts)`, so a model within `maxParts` never runs out of units.
 */
export declare const limits: (budget?: Partial<Plain.Limits>) => Plain.Limits & {
    readonly maxUnits: number;
};
export type Progress<Out> = {
    readonly _tag: "Partial";
    readonly value: Out;
    readonly units: number;
} | {
    readonly _tag: "Done";
    readonly value: Out;
    readonly units: number;
};
/** A finished run. */
export declare const done: <Out>(value: Out) => Plain.Run<Out>;
/** A run from a step function over state (helper for engine authors). */
export declare const make: <S, Out>(options: {
    readonly init: () => S;
    readonly step: (state: S, budget: number) => {
        readonly units: number;
        readonly done?: Out | undefined;
    };
    readonly peek?: ((state: S) => Out | undefined) | undefined;
}) => Plain.Run<Out>;
/** Runs `self`, then feeds its output to `f` (fitting chains form attempts this way). */
export declare const flatMap: {
    <A, B>(f: (a: A) => Plain.Run<B>): (self: Plain.Run<A>) => Plain.Run<B>;
    <A, B>(self: Plain.Run<A>, f: (a: A) => Plain.Run<B>): Plain.Run<B>;
};
export declare const map: {
    <A, B>(f: (a: A) => B): (self: Plain.Run<A>) => Plain.Run<B>;
    <A, B>(self: Plain.Run<A>, f: (a: A) => B): Plain.Run<B>;
};
/** Steps several runs in turn and keeps the finished output with the lowest score. */
export declare const best: <Out>(runs: ReadonlyArray<Plain.Run<Out>>, score: (out: Out) => number) => Plain.Run<Out>;
/**
 * Runs a run to its end synchronously, within `maxUnits` units: its output, or none when the units run out first. Each
 * step is handed the units left and charged at least 1, so a run that reports no units still stops. For the plain
 * paths that cannot yield (a static page's widths, a placement made elsewhere finished in place).
 */
export declare const drain: {
    (maxUnits: number): <Out>(run: Plain.Run<Out>) => Option.Option<Out>;
    <Out>(run: Plain.Run<Out>, maxUnits: number): Option.Option<Out>;
};
/**
 * The same run, calling `onPeek` with its best output so far (`Run.peek`) after each step that leaves it unfinished
 * with one: a provisional drawing shown between slices.
 */
export declare const tap: {
    <Out>(onPeek: (peeked: Out) => void): (self: Plain.Run<Out>) => Plain.Run<Out>;
    <Out>(self: Plain.Run<Out>, onPeek: (peeked: Out) => void): Plain.Run<Out>;
};
/**
 * Runs in slices of about `sliceMs`, yielding between them, and fails with the units it went over as plain data:
 * `run` is this with a `TooLarge` error and a span. A slice is timed by the fiber's `Clock`: under a `TestClock`
 * that no one moves, each slice takes no time, and the units per slice grow to their cap.
 */
export declare const sliced: {
    (limits: Plain.Limits): <Out>(run: Plain.Run<Out>) => Effect.Effect<Out, Plain.Over>;
    <Out>(run: Plain.Run<Out>, limits: Plain.Limits): Effect.Effect<Out, Plain.Over>;
};
/**
 * Runs in slices of about `sliceMs` by the fiber's `Clock`, yielding between them: an interrupt lands within one
 * slice.
 */
export declare const run: {
    (name: string): <Out>(run: Plain.Run<Out>) => Effect.Effect<Out, Problem.DiagramError>;
    <Out>(run: Plain.Run<Out>, name: string): Effect.Effect<Out, Problem.DiagramError>;
};
/** Like `run`, and emits the best output after each slice that changed it, then the final one. */
export declare const progress: {
    (name: string): <Out>(run: Plain.Run<Out>) => Stream.Stream<Progress<Out>, Problem.DiagramError>;
    <Out>(run: Plain.Run<Out>, name: string): Stream.Stream<Progress<Out>, Problem.DiagramError>;
};
