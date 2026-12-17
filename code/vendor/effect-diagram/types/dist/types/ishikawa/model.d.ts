/**
 * Ishikawa, part 1 of 4: the model Schema. An effect, and its causes as a flat list, each naming the cause it
 * explains; a cause with no parent is a category, a bone on the spine. Every cause is a part with an id, selectors,
 * patches and drags; causes keep their order in the list.
 *
 * @since 1.0.0
 */
import * as M from "@effect-diagram/core/kit/Model";
import type * as Schema from "effect/Schema";
export declare const Cause: Schema.Struct<{
    id: Schema.String;
    label: Schema.optionalKey<Schema.String>;
    parent: Schema.optionalKey<Schema.String>;
}>;
declare const _Model: Schema.Struct<{
    readonly title: Schema.optionalKey<Schema.String>;
    readonly description: Schema.optionalKey<Schema.String>;
    readonly look: Schema.optionalKey<Schema.Codec<import("@effect-diagram/scene/Look").Override, unknown, never, never>>;
    readonly layout: Schema.optionalKey<Schema.Codec<import("@effect-diagram/layout/Layout").Settings, import("@effect-diagram/layout/Layout").Settings, never, never>>;
} & {
    /** What the causes lead to, at the fish's head. */
    effect: Schema.optionalKey<Schema.String>;
    causes: Schema.$Array<Schema.Struct<{
        id: Schema.String;
        label: Schema.optionalKey<Schema.String>;
        parent: Schema.optionalKey<Schema.String>;
    }>>;
}>;
export interface Ishikawa extends M.Of<typeof _Model> {
}
export declare const Model: Schema.Codec<Ishikawa, unknown>;
export {};
