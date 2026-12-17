/**
 * Timeline, the model Schema: periods in order, each with its events, grouped in sections.
 *
 * Collections are flat: `sections` (groups) and `periods` (items, in order). A period names its section; its events
 * are its own text, in order. A period with no `id` is keyed by its place (`#3`).
 *
 * @since 1.0.0
 */
import * as M from "@effect-diagram/core/kit/Model";
import * as Schema from "effect/Schema";
export declare const Section: Schema.Struct<{
    id: Schema.String;
    name: Schema.String;
}>;
export declare const Period: Schema.Struct<{
    id: Schema.optionalKey<Schema.String>;
    /** When: a date, an age or a name (2004, Industry 1.0). */
    name: Schema.String;
    section: Schema.optionalKey<Schema.String>;
    /** What happened in the period, in order. */
    events: Schema.optionalKey<Schema.$Array<Schema.String>>;
}>;
declare const _Model: Schema.Struct<{
    readonly title: Schema.optionalKey<Schema.String>;
    readonly description: Schema.optionalKey<Schema.String>;
    readonly look: Schema.optionalKey<Schema.Codec<import("@effect-diagram/scene/Look").Override, unknown, never, never>>;
    readonly layout: Schema.optionalKey<Schema.Codec<import("@effect-diagram/layout/Layout").Settings, import("@effect-diagram/layout/Layout").Settings, never, never>>;
} & {
    sections: Schema.optionalKey<Schema.$Array<Schema.Struct<{
        id: Schema.String;
        name: Schema.String;
    }>>>;
    periods: Schema.$Array<Schema.Struct<{
        id: Schema.optionalKey<Schema.String>;
        /** When: a date, an age or a name (2004, Industry 1.0). */
        name: Schema.String;
        section: Schema.optionalKey<Schema.String>;
        /** What happened in the period, in order. */
        events: Schema.optionalKey<Schema.$Array<Schema.String>>;
    }>>;
}>;
export interface Timeline extends M.Of<typeof _Model> {
}
export type Period = typeof Period.Type;
export type Section = typeof Section.Type;
export declare const Model: Schema.Codec<Timeline, unknown>;
export {};
