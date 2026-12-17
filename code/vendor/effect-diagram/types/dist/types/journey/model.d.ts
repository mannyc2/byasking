/**
 * Journey, the model Schema: tasks in order, each scored for how it felt and done by its actors, grouped in sections.
 *
 * Collections are flat: `sections` (groups) and `tasks` (items, in order). A task names its section; its actors are
 * names, so the same name in two tasks is one actor. A task with no `id` is keyed by its place (`#3`).
 *
 * @since 1.0.0
 */
import * as M from "@effect-diagram/core/kit/Model";
import * as Schema from "effect/Schema";
export declare const Section: Schema.Struct<{
    id: Schema.String;
    name: Schema.String;
}>;
export declare const Task: Schema.Struct<{
    id: Schema.optionalKey<Schema.String>;
    name: Schema.String;
    section: Schema.optionalKey<Schema.String>;
    /** How it felt, from 1 (worst) to 5 (best). */
    score: Schema.Finite;
    /** Who takes part, by name. */
    actors: Schema.optionalKey<Schema.$Array<Schema.String>>;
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
    tasks: Schema.$Array<Schema.Struct<{
        id: Schema.optionalKey<Schema.String>;
        name: Schema.String;
        section: Schema.optionalKey<Schema.String>;
        /** How it felt, from 1 (worst) to 5 (best). */
        score: Schema.Finite;
        /** Who takes part, by name. */
        actors: Schema.optionalKey<Schema.$Array<Schema.String>>;
    }>>;
}>;
export interface Journey extends M.Of<typeof _Model> {
}
export type Task = typeof Task.Type;
export type Section = typeof Section.Type;
export declare const Model: Schema.Codec<Journey, unknown>;
export {};
