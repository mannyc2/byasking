/**
 * XY chart, part 1 of 4: the model Schema. Rows are the categories, keyed by their label, each holding one value per
 * series; series are drawn as bars or lines. Rows are parts, so a bar and a pie slice of the same row share a key
 * (the morph pairs them), a repeated category is caught by the catalog, and layout and look rules address rows and
 * series by key. A CSV table maps onto it directly: the first column names the rows, every other is a series.
 *
 * @since 1.0.0
 */
import * as M from "@effect-diagram/core/kit/Model";
import * as Schema from "effect/Schema";
/** An axis: its title and, for the value axis or a numeric axis across, its range. */
export declare const Axis: Schema.Struct<{
    title: Schema.optionalKey<Schema.String>;
    min: Schema.optionalKey<Schema.Finite>;
    max: Schema.optionalKey<Schema.Finite>;
}>;
export declare const Series: Schema.Struct<{
    id: Schema.optionalKey<Schema.String>;
    kind: Schema.Literals<readonly ["bar", "line"]>;
    title: Schema.optionalKey<Schema.String>;
}>;
export declare const Row: Schema.Struct<{
    label: Schema.String;
    values: Schema.$Array<Schema.NullOr<Schema.Finite>>;
    notes: Schema.optionalKey<Schema.$Array<Schema.String>>;
}>;
declare const _Model: Schema.Struct<{
    readonly title: Schema.optionalKey<Schema.String>;
    readonly description: Schema.optionalKey<Schema.String>;
    readonly look: Schema.optionalKey<Schema.Codec<import("@effect-diagram/scene/Look").Override, unknown, never, never>>;
    readonly layout: Schema.optionalKey<Schema.Codec<import("@effect-diagram/layout/Layout").Settings, import("@effect-diagram/layout/Layout").Settings, never, never>>;
} & {
    orientation: Schema.optionalKey<Schema.Literals<readonly ["vertical", "horizontal"]>>;
    x: Schema.optionalKey<Schema.Struct<{
        title: Schema.optionalKey<Schema.String>;
        min: Schema.optionalKey<Schema.Finite>;
        max: Schema.optionalKey<Schema.Finite>;
    }>>;
    y: Schema.optionalKey<Schema.Struct<{
        title: Schema.optionalKey<Schema.String>;
        min: Schema.optionalKey<Schema.Finite>;
        max: Schema.optionalKey<Schema.Finite>;
    }>>;
    series: Schema.$Array<Schema.Struct<{
        id: Schema.optionalKey<Schema.String>;
        kind: Schema.Literals<readonly ["bar", "line"]>;
        title: Schema.optionalKey<Schema.String>;
    }>>;
    rows: Schema.$Array<Schema.Struct<{
        label: Schema.String;
        values: Schema.$Array<Schema.NullOr<Schema.Finite>>;
        notes: Schema.optionalKey<Schema.$Array<Schema.String>>;
    }>>;
    showValues: Schema.optionalKey<Schema.Boolean>;
    legend: Schema.optionalKey<Schema.Boolean>;
    width: Schema.optionalKey<Schema.Finite>;
    height: Schema.optionalKey<Schema.Finite>;
}>;
export interface XyChart extends M.Of<typeof _Model> {
}
export type Row = typeof Row.Type;
export type Series = typeof Series.Type;
export declare const Model: Schema.Codec<XyChart, unknown>;
export {};
