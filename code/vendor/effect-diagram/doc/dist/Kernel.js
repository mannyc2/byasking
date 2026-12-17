import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import { dual } from "effect/Function";
import * as Option from "effect/Option";
import * as Stream from "effect/Stream";
import * as Plain from "./internal/run/run.js";
import * as Problem from "./Problem.js";
export class Budget extends /*#__PURE__*/ Context.Reference("effect-diagram/Kernel/Budget", {
    defaultValue: () => Plain.defaults
}) {
}
/**
 * A budget with every limit filled in and made finite and non-negative, `maxUnits` a whole number: absent, it is
 * `maxParts * (5_000 + 10 * maxParts)`, so a model within `maxParts` never runs out of units.
 */
export const limits = Plain.limits;
/** A finished run. */
export const done = Plain.done;
/** A run from a step function over state (helper for engine authors). */
export const make = Plain.make;
/** Runs `self`, then feeds its output to `f` (fitting chains form attempts this way). */
export const flatMap = Plain.flatMap;
export const map = Plain.map;
/** Steps several runs in turn and keeps the finished output with the lowest score. */
export const best = Plain.best;
/**
 * Runs a run to its end synchronously, within `maxUnits` units: its output, or none when the units run out first. Each
 * step is handed the units left and charged at least 1, so a run that reports no units still stops. For the plain
 * paths that cannot yield (a static page's widths, a placement made elsewhere finished in place).
 */
export const drain = /*#__PURE__*/ dual(2, (run, maxUnits) => {
    let left = maxUnits;
    while (left > 0) {
        const before = run.units;
        const out = run.step(left);
        if (out !== undefined)
            return Option.some(out);
        left -= Math.max(1, run.units - before);
    }
    return Option.none();
});
/**
 * The same run, calling `onPeek` with its best output so far (`Run.peek`) after each step that leaves it unfinished
 * with one: a provisional drawing shown between slices.
 */
export const tap = /*#__PURE__*/ dual(2, (self, onPeek) => ({
    get units() {
        return self.units;
    },
    step: (budget) => {
        const out = self.step(budget);
        const peeked = out === undefined ? self.peek?.() : undefined;
        if (peeked !== undefined)
            onPeek(peeked);
        return out;
    },
    peek: () => self.peek?.()
}));
/**
 * `clock`'s time in milliseconds, by its monotonic reading: as fine as `performance.now` (the live clock reads that
 * in a page, and hrtime, the same source, under Bun and Node), and a `TestClock` sets it. Its wall-clock readings are
 * whole milliseconds (`currentTimeMillisUnsafe`), or jump where the wall clock is corrected (`currentTimeNanosUnsafe`).
 */
const millis = (clock) => () => Number(clock.monotonicTimeNanosUnsafe()) / 1_000_000;
/** The slice loop `sliced`, `run` and `Diagram.draw` share. */
const slicedLoop = (run, budget) => Effect.clockWith((clock) => {
    const next = Plain.slices(run, budget, millis(clock));
    const loop = Effect.suspend(() => {
        const r = next();
        if (r === undefined)
            return Effect.andThen(Effect.yieldNow, loop);
        return "over" in r ? Effect.fail(r) : Effect.succeed(r.value);
    });
    return loop;
});
/**
 * Runs in slices of about `sliceMs`, yielding between them, and fails with the units it went over as plain data:
 * `run` is this with a `TooLarge` error and a span. A slice is timed by the fiber's `Clock`: under a `TestClock`
 * that no one moves, each slice takes no time, and the units per slice grow to their cap.
 */
export const sliced = /*#__PURE__*/ dual(2, slicedLoop);
/** The error past the units cap. */
const tooLarge = (o) => new Problem.DiagramError({ reason: new Problem.TooLarge({ limit: "units", max: o.max, actual: o.over }) });
/**
 * Runs in slices of about `sliceMs` by the fiber's `Clock`, yielding between them: an interrupt lands within one
 * slice.
 */
export const run = /*#__PURE__*/ dual(2, (run, name) => Effect.flatMap(Budget, (budget) => slicedLoop(run, budget)).pipe(Effect.mapError(tooLarge), Effect.withSpan(name)));
/** Like `run`, and emits the best output after each slice that changed it, then the final one. */
export const progress = /*#__PURE__*/ dual(2, (run, name) => Stream.unwrap(Effect.clockWith((clock) => Effect.map(Budget, (budget) => {
    const next = Plain.slices(run, budget, millis(clock));
    let last;
    let finished = false;
    const pull = Effect.suspend(() => {
        if (finished)
            return Effect.undefined;
        const r = next();
        if (r !== undefined) {
            if ("over" in r)
                return Effect.fail(tooLarge(r));
            finished = true;
            return Effect.succeed([{ _tag: "Done", value: r.value, units: run.units }, undefined]);
        }
        const peeked = run.peek?.();
        if (peeked === undefined || peeked === last)
            return Effect.andThen(Effect.yieldNow, pull);
        last = peeked;
        return Effect.as(Effect.yieldNow, [{ _tag: "Partial", value: peeked, units: run.units }, undefined]);
    });
    return Stream.unfold(undefined, () => pull);
}))).pipe(Stream.withSpan(name)));
