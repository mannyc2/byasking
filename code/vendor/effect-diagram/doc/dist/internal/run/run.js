/**
 * The plain half of `Kernel`: resumable runs, their combinators, the limits and the slicer, with no Effect and no
 * Schema (`Kernel.sliced` drives the slicer in Effect).
 */
import * as Array from "effect/Array";
import { dual } from "effect/Function";
import * as Number from "effect/Number";
/** `Kernel.Budget`'s default. */
export const defaults = { sliceMs: 4, maxParts: 2_000, maxSource: 200_000 };
const safeUnits = (u) => (globalThis.Number.isFinite(u) && u > 0 ? u : 0);
const bound = (v, fallback, min) => v !== undefined && globalThis.Number.isFinite(v) ? Math.max(min, v) : fallback;
/**
 * The limits with `maxUnits` filled in and sanitized to finite non-negative numbers (`maxUnits` rounded to an int).
 * Absent, `maxUnits` is `maxParts * (5_000 + 10 * maxParts)` (50 million at 2,000 parts).
 */
export const limits = (budget) => {
    const maxParts = Math.round(bound(budget?.maxParts, defaults.maxParts, 0));
    const maxSource = Math.round(bound(budget?.maxSource, defaults.maxSource, 0));
    const sliceMs = bound(budget?.sliceMs, defaults.sliceMs, 0.05);
    const derived = Math.round(maxParts * (5_000 + 10 * maxParts));
    const maxUnits = Math.round(bound(budget?.maxUnits, derived, 0));
    return { sliceMs, maxParts, maxSource, maxUnits };
};
/** A finished run. */
export const done = (value) => ({ step: () => value, units: 0, peek: () => value });
/** A run from a step function over state (helper for engine authors). */
export const make = (options) => {
    let state;
    let out;
    let units = 0;
    return {
        get units() {
            return units;
        },
        step(budget) {
            if (out !== undefined)
                return out;
            state ??= options.init();
            let left = globalThis.Number.isFinite(budget) ? budget : budget === Infinity ? Infinity : 0;
            do {
                const r = options.step(state, left);
                const u = safeUnits(r.units);
                units += u;
                left -= Math.max(1, u);
                if (r.done !== undefined)
                    return (out = r.done);
            } while (left > 0);
            return undefined;
        },
        peek: () => out ?? (state === undefined ? undefined : options.peek?.(state))
    };
};
/** Runs `self`, then feeds its output to `f` (fitting chains form attempts this way). */
export const flatMap = /*#__PURE__*/ dual(2, (self, f) => {
    let next;
    return {
        get units() {
            return self.units + (next?.units ?? 0);
        },
        step(budget) {
            if (next === undefined) {
                const before = self.units;
                const a = self.step(budget);
                if (a === undefined)
                    return undefined;
                next = f(a);
                budget -= Math.max(1, safeUnits(self.units - before));
                if (budget <= 0)
                    return undefined;
            }
            return next.step(budget);
        },
        peek: () => next?.peek?.()
    };
});
export const map = /*#__PURE__*/ dual(2, (self, f) => {
    let out;
    let peeked;
    return {
        get units() {
            return self.units;
        },
        step(budget) {
            if (out !== undefined)
                return out.value;
            const a = self.step(budget);
            return a === undefined ? undefined : (out = { value: f(a) }).value;
        },
        peek: () => {
            if (out !== undefined)
                return out.value;
            const a = self.peek?.();
            if (a === undefined)
                return undefined;
            if (peeked === undefined || !Object.is(peeked.input, a))
                peeked = { input: a, value: f(a) };
            return peeked.value;
        }
    };
});
/** Steps several runs in turn and keeps the finished output with the lowest score (`NaN` normalized to `Infinity`). */
export const best = (runs, score) => {
    if (runs.length === 0) {
        let spent = 0;
        return {
            get units() {
                return spent;
            },
            step: (b) => {
                spent += Math.max(1, safeUnits(b));
                return undefined;
            },
            peek: () => undefined
        };
    }
    let i = 0;
    let low = Infinity;
    let has = false;
    let winner;
    return {
        get units() {
            return Number.sumAll(Array.map(runs, (r) => r.units));
        },
        step(budget) {
            while (i < runs.length) {
                const run = runs[i];
                if (run === undefined)
                    break;
                const before = run.units;
                const out = run.step(budget);
                if (out === undefined)
                    return undefined;
                const raw = score(out);
                const s = globalThis.Number.isNaN(raw) ? Infinity : raw;
                if (!has || s < low) {
                    winner = out;
                    low = s;
                    has = true;
                }
                i++;
                budget -= Math.max(1, safeUnits(run.units - before));
                if (budget <= 0 && i < runs.length)
                    return undefined;
            }
            return winner;
        },
        peek: () => (has ? winner : runs[0]?.peek?.())
    };
};
/**
 * Slices of about `sliceMs`: the units per slice adapt to how long the last slice took by `now`, the time in
 * milliseconds from any origin, finer than a millisecond (a slice's time is floored at 0.05 ms). Each call steps once
 * and returns the output, `Over` once the work passes `maxUnits`, or undefined to go on.
 */
export const slices = (run, budget, now) => {
    const { maxUnits, sliceMs } = limits(budget);
    let per = 2_000;
    let spent = 0;
    return () => {
        const t0 = now();
        const before = run.units;
        // pattern-exception: PAT-04 — once a slice, for every run a draw makes (bench: corpus draw 1.110 with effect/Number on this and the other per-call paths, 0.977 native, A/A 1.004)
        // oxlint-disable-next-line effecttsgo/prefer-effect-number
        const out = run.step(Math.min(per, Math.max(1, maxUnits - spent)));
        const delta = safeUnits(run.units - before);
        if (out !== undefined) {
            const total = spent + delta;
            return total > maxUnits ? { over: Math.round(total), max: maxUnits } : { value: out };
        }
        // At least 1 a step, so a run that reports no units still reaches the cap.
        spent += Math.max(1, delta);
        if (spent >= maxUnits)
            return { over: Math.round(spent), max: maxUnits };
        per = Number.clamp(Math.round(per * Math.min(4, sliceMs / Math.max(now() - t0, 0.05))), {
            minimum: 100,
            maximum: 1000000
        });
        return undefined;
    };
};
