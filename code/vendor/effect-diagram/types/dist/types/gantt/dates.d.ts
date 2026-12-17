import type { Gantt } from "./model.js";
export declare const DURATION: RegExp;
/** Writes `t` in a dayjs format; an empty format is dayjs's default. */
export declare const format: (t: number, template: string) => string;
/**
 * Reads `text` in a dayjs format, strictly. Fields the format leaves out come from `ref` (the chart's today) as
 * dayjs takes them from now: the day and month of `ref` when no year or month is written, else the first.
 */
export declare const parse: (text: string, template: string, ref: number) => number | undefined;
/**
 * What JavaScript's own reader takes that matters for a start the format does not read (Mermaid falls back to
 * `new Date(text)` there): ISO dates and times, and `YYYY/MM/DD`, in UTC.
 */
export declare const loose: (text: string) => number | undefined;
/** `t` plus a duration, as dayjs adds it: days and weeks rounded to whole days, months and years by the calendar. */
export declare const add: (t: number, value: number, unit: string) => number | undefined;
/** Whether a day is left out of the work, as Mermaid's `isInvalidDate` decides: includes first, then excludes. */
export declare const excluder: (model: Gantt, template: string) => ((t: number) => boolean) | undefined;
