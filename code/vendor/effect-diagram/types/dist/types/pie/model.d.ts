/**
 * Pie, part 1 of 4: the model Schema. Named slices with values, drawn as wedges whose angles are their shares; a
 * ring is a pie with a hole. Slices are parts keyed by their label, so renames, look rules, layout rules and the
 * morph from a bar chart address them alike.
 *
 * @since 1.0.0
 */
import * as M from "@effect-diagram/core/kit/Model";
import type * as Schema from "effect/Schema";
export declare const Slice: Schema.Struct<{
    label: Schema.String;
    value: Schema.Finite;
}>;
declare const _Model: Schema.Struct<{
    readonly title: Schema.optionalKey<Schema.String>;
    readonly description: Schema.optionalKey<Schema.String>;
    readonly look: Schema.optionalKey<Schema.Codec<import("@effect-diagram/scene/Look").Override, unknown, never, never>>;
    readonly layout: Schema.optionalKey<Schema.Codec<import("@effect-diagram/layout/Layout").Settings, import("@effect-diagram/layout/Layout").Settings, never, never>>;
} & {
    slices: Schema.$Array<Schema.Struct<{
        label: Schema.String;
        value: Schema.Finite;
    }>>;
    showData: Schema.optionalKey<Schema.Boolean>;
    ring: Schema.optionalKey<Schema.Finite>;
    labelAt: Schema.optionalKey<Schema.Finite>;
    legend: Schema.optionalKey<Schema.Literals<readonly ["left", "right", "top", "bottom", "center"]>>;
}>;
export interface Pie extends M.Of<typeof _Model> {
}
export type Slice = typeof Slice.Type;
export declare const Model: Schema.Codec<Pie, unknown>;
export {};
