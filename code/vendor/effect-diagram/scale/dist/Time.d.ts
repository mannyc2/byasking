import * as Option from "effect/Option";
/** A second in milliseconds. */
export declare const SECOND = 1000;
/** A minute in milliseconds. */
export declare const MINUTE: number;
/** An hour in milliseconds. */
export declare const HOUR: number;
/** A day in milliseconds: UTC has no daylight saving, so every day is this long. */
export declare const DAY: number;
/** A week in milliseconds. */
export declare const WEEK: number;
/** A calendar unit: what `offset` steps by, and the grid `floor` and `every` keep to. */
export type Unit = "millisecond" | "second" | "minute" | "hour" | "day" | "week" | "month" | "year";
/** A step between ticks: `step` units. */
export interface Step {
    /** The calendar unit stepped by. */
    readonly unit: Unit;
    /** How many units one step is, a whole number from 1. */
    readonly step: number;
}
/** The months' English names, January first, as `Fields.mo` counts them. */
export declare const MONTHS: ReadonlyArray<string>;
/** The weekdays' English names, Sunday first, as `Fields.wd` counts them. */
export declare const WEEKDAYS: ReadonlyArray<string>;
/** A UTC time's calendar fields, by the names `utc` takes them. */
export interface Fields {
    /** The year, proleptic Gregorian: 0 is 1 BC. */
    readonly y: number;
    /** The month, 0 (January) to 11. */
    readonly mo: number;
    /** The day of the month, from 1. */
    readonly d: number;
    /** The hour, 0 to 23. */
    readonly h: number;
    /** The minute, 0 to 59. */
    readonly mi: number;
    /** The second, 0 to 59. */
    readonly s: number;
    /** The millisecond, 0 to 999. */
    readonly ms: number;
    /** The day of the week, 0 (Sunday) to 6. */
    readonly wd: number;
}
/** A UTC time's calendar fields, by Howard Hinnant's civil-from-days (plain arithmetic, no `Date`). */
export declare const fields: (t: number) => Fields;
/** The UTC time of calendar fields; months and days past their end roll over, as `Date.UTC`'s do. */
export declare const utc: (y: number, mo: number, d?: number, h?: number, mi?: number, s?: number, ms?: number) => number;
/**
 * `n` units after `t`, or before it when `n` is negative. Months and years go by the calendar, and a day past the new
 * month's end rolls over into the next, as `Date.UTC`'s does.
 */
export declare const offset: (t: number, unit: Unit, n: number) => number;
/** The start of the unit `t` is in: its second, minute, hour or day, its week (from Sunday), its month or its year. */
export declare const floor: (t: number, unit: Unit) => number;
/** Every `step` units from `from` to `to`, on the unit's grid; none when the times would be more than `limit`. */
export declare const every: (from: number, to: number, unit: Unit, step: number, limit?: number) => Option.Option<ReadonlyArray<number>>;
/** A round step (1, 2 or 5 times a power of ten) for about `count` steps over `span`: d3's thresholds. */
export declare const niceStep: (span: number, count: number) => number;
/** The ladder's step nearest (by ratio) to `count` steps over the interval; below it round milliseconds, above it years. */
export declare const autoStep: (from: number, to: number, count: number) => Step;
/** d3's multi-scale label: the coarsest unit the time is not a whole multiple of. */
export declare const multiFormat: (t: number) => string;
/**
 * A d3 `utcFormat` formatter: `%Y-%m-%d`, `%b %d`, the pad modifiers `-`, `_` and `0`; an unknown letter prints as
 * written, without its `%`. The spec is read once, when the formatter is made: make one per spec, not one per time.
 */
export declare const format: (spec: string) => (t: number) => string;
