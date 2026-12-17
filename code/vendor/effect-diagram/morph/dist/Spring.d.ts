import * as Equal from "effect/Equal";
import type * as Curve from "./Curve.js";
/** The physical unit of a channel, which sets when it has settled. */
export type Unit = "px" | "rad" | "opacity" | "scale" | "oklab";
/** When a channel has settled: within `value` of its target and slower than `velocity` per second. */
export interface Rest extends Equal.Equal {
    /** The most a settled value is from its target, in the channel's unit. */
    readonly value: number;
    /** The most a settled velocity is, in the channel's unit per second. */
    readonly velocity: number;
}
/**
 * Each unit's rest: px 0.05 and 5 px/s, rad 0.001 and 0.01 rad/s, opacity 1/512 and 0.01 per second, scale 0.0001 and
 * 0.001 per second, OKLab 0.001 and 0.01 per second.
 */
export declare const rest: Readonly<Record<Unit, Rest>>;
/** One spring of any number of dimensions: `value`, `velocity` (per second) and `target` are as long as each other. */
export interface Channel {
    /** What it moves. */
    readonly key: string;
    /** Its unit. */
    readonly unit: Unit;
    /** Its spring. */
    readonly config: Curve.NormalizedSpring;
    /** Where it is. */
    readonly value: ReadonlyArray<number>;
    /** How fast it moves, per second. */
    readonly velocity: ReadonlyArray<number>;
    /** Where it pulls toward. */
    readonly target: ReadonlyArray<number>;
}
/** A channel at `value` pulling toward `target`, still unless `velocity` is given. */
export declare const channel: (options: {
    readonly key: string;
    readonly unit: Unit;
    readonly config: Curve.SpringConfig;
    readonly value: ReadonlyArray<number>;
    readonly target: ReadonlyArray<number>;
    readonly velocity?: ReadonlyArray<number> | undefined;
}) => Channel;
/**
 * The channel `dtMs` ms on, in closed form (`dtMs` under 0 is 0). It never snaps: `step(step(s, a), b)` is
 * `step(s, a + b)` within rounding.
 */
export declare const step: {
    (dtMs: number): (self: Channel) => Channel;
    (self: Channel, dtMs: number): Channel;
};
/** The channel pulling toward a new target, its value and velocity kept exactly: C¹ by construction. */
export declare const retarget: {
    (target: ReadonlyArray<number>): (self: Channel) => Channel;
    (self: Channel, target: ReadonlyArray<number>): Channel;
};
/** Whether the channel has settled: every dimension within `threshold` (its unit's `rest` unless given). */
export declare const isSettled: {
    (threshold?: Rest): (self: Channel) => boolean;
    (self: Channel, threshold?: Rest): boolean;
};
/** The channel on its target, still: what a caller commits once it has settled. */
export declare const snap: (self: Channel) => Channel;
