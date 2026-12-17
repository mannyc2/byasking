/**
 * Gantt, the model Schema: tasks on a time axis, grouped in sections.
 *
 * Collections are flat, as in every type: `sections` (groups) and `tasks` (items, in order). A task names its
 * section (`section`), the tasks it follows (`after`) and the tasks it ends at (`until`), so the catalog checks
 * those names, points problems at `/tasks/<id>/after/0`, and fixes a misspelt name to the nearest other task.
 * Dates are text in the chart's `dateFormat` (dayjs tokens, default `YYYY-MM-DD`), as Mermaid writes them;
 * durations are `3d`, `1.5w`, `20h` (`ms s m h d w M y`). Scheduling is plain code in `plan.ts` on epoch ms.
 *
 * A task needs a start (`start`, `after`, or the end of the task before it) and an end (`end`, `duration` or
 * `until`); a task with none of the three ends where it starts and is reported. A task with no `id` is keyed by
 * its place (`#3`), as the core keys parts without ids.
 *
 * @since 1.0.0
 */
import * as M from "@effect-diagram/core/kit/Model";
import * as Schema from "effect/Schema";
export declare const Duration: Schema.String;
export declare const Section: Schema.Struct<{
    id: Schema.String;
    name: Schema.String;
}>;
export declare const Task: Schema.Struct<{
    id: Schema.optionalKey<Schema.String>;
    name: Schema.String;
    section: Schema.optionalKey<Schema.String>;
    /** A date in the chart's format. With neither `start` nor `after`, the task starts when the one before it ends. */
    start: Schema.optionalKey<Schema.String>;
    /** Starts when the latest of these tasks ends. */
    after: Schema.optionalKey<Schema.$Array<Schema.String>>;
    /** A date in the chart's format. */
    end: Schema.optionalKey<Schema.String>;
    duration: Schema.optionalKey<Schema.String>;
    /** Ends when the earliest of these tasks starts. */
    until: Schema.optionalKey<Schema.$Array<Schema.String>>;
    active: Schema.optionalKey<Schema.Boolean>;
    done: Schema.optionalKey<Schema.Boolean>;
    crit: Schema.optionalKey<Schema.Boolean>;
    milestone: Schema.optionalKey<Schema.Boolean>;
    /** A line down the whole chart at the task's start, with no row of its own. */
    vert: Schema.optionalKey<Schema.Boolean>;
    link: Schema.optionalKey<Schema.String>;
    /** A callback a host runs when the task is pressed (Mermaid's `click id call name(args)`). */
    call: Schema.optionalKey<Schema.String>;
}>;
export declare const weekdays: readonly ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
declare const _Model: Schema.Struct<{
    readonly title: Schema.optionalKey<Schema.String>;
    readonly description: Schema.optionalKey<Schema.String>;
    readonly look: Schema.optionalKey<Schema.Codec<import("@effect-diagram/scene/Look").Override, unknown, never, never>>;
    readonly layout: Schema.optionalKey<Schema.Codec<import("@effect-diagram/layout/Layout").Settings, import("@effect-diagram/layout/Layout").Settings, never, never>>;
} & {
    /** dayjs tokens for dates in the model; default `YYYY-MM-DD`. */
    dateFormat: Schema.optionalKey<Schema.String>;
    /**
     * The time axis's ends, in ms since the epoch: what `resolve` writes so gantt charts side by side share one time
     * scale. The axis still holds every task, so ends inside the tasks' times are widened. Mermaid has no syntax for it.
     */
    domain: Schema.optionalKey<Schema.Tuple<readonly [Schema.Finite, Schema.Finite]>>;
    /** d3 time-format directives for axis labels; absent, the axis labels each tick by its coarsest field. */
    axisFormat: Schema.optionalKey<Schema.String>;
    /** A tick every so many units (`1week`, `2day`, `6hour`); absent, round steps that fit the room. */
    tickInterval: Schema.optionalKey<Schema.String>;
    /** The day weekly ticks start on. */
    weekday: Schema.optionalKey<Schema.Literals<readonly ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]>>;
    /** The first day of a two-day weekend; default saturday. */
    weekend: Schema.optionalKey<Schema.Literals<readonly ["friday", "saturday"]>>;
    /** Days left out of the work: `weekends`, weekday names and dates. */
    excludes: Schema.optionalKey<Schema.$Array<Schema.String>>;
    /** Days kept in the work though `excludes` names them. */
    includes: Schema.optionalKey<Schema.$Array<Schema.String>>;
    /** An end date counts the whole day it names. */
    inclusiveEndDates: Schema.optionalKey<Schema.Boolean>;
    /** The date tasks with nothing to follow start on, and where the today line is drawn. Never read from a clock. */
    today: Schema.optionalKey<Schema.String>;
    /** `off` hides the today line; any other text is kept for Mermaid. */
    todayMarker: Schema.optionalKey<Schema.String>;
    /** The axis is drawn at the foot as well as on top. */
    topAxis: Schema.optionalKey<Schema.Boolean>;
    /** Tasks of a section share rows where they do not overlap (Mermaid's `displayMode: compact`). */
    compact: Schema.optionalKey<Schema.Boolean>;
    sections: Schema.optionalKey<Schema.$Array<Schema.Struct<{
        id: Schema.String;
        name: Schema.String;
    }>>>;
    tasks: Schema.$Array<Schema.Struct<{
        id: Schema.optionalKey<Schema.String>;
        name: Schema.String;
        section: Schema.optionalKey<Schema.String>;
        /** A date in the chart's format. With neither `start` nor `after`, the task starts when the one before it ends. */
        start: Schema.optionalKey<Schema.String>;
        /** Starts when the latest of these tasks ends. */
        after: Schema.optionalKey<Schema.$Array<Schema.String>>;
        /** A date in the chart's format. */
        end: Schema.optionalKey<Schema.String>;
        duration: Schema.optionalKey<Schema.String>;
        /** Ends when the earliest of these tasks starts. */
        until: Schema.optionalKey<Schema.$Array<Schema.String>>;
        active: Schema.optionalKey<Schema.Boolean>;
        done: Schema.optionalKey<Schema.Boolean>;
        crit: Schema.optionalKey<Schema.Boolean>;
        milestone: Schema.optionalKey<Schema.Boolean>;
        /** A line down the whole chart at the task's start, with no row of its own. */
        vert: Schema.optionalKey<Schema.Boolean>;
        link: Schema.optionalKey<Schema.String>;
        /** A callback a host runs when the task is pressed (Mermaid's `click id call name(args)`). */
        call: Schema.optionalKey<Schema.String>;
    }>>;
}>;
export interface Gantt extends M.Of<typeof _Model> {
}
export type Task = typeof Task.Type;
export type Section = typeof Section.Type;
export declare const Model: Schema.Codec<Gantt, unknown>;
export {};
