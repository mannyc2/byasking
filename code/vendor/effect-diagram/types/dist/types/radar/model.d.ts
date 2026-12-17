/**
 * Radar, part 1 of 4: the model Schema. Axes are the things measured, each a spoke from the middle; curves are the
 * things measured on every axis, each a shape around the middle. Both are parts keyed by their id, so look rules and
 * layout rules address them, and a curve holds one value per axis in the axes' order. The scale runs from `min` at
 * the middle to `max` at the rim in `ticks` rings, round or straight-sided.
 *
 * @since 1.0.0
 */
import * as M from "@effect-diagram/core/kit/Model";
import * as Schema from "effect/Schema";
export declare const Axis: Schema.Struct<{
    id: Schema.String;
    label: Schema.optionalKey<Schema.String>;
}>;
export declare const Curve: Schema.Struct<{
    id: Schema.String;
    label: Schema.optionalKey<Schema.String>;
    values: Schema.$Array<Schema.Finite>;
}>;
declare const _Model: Schema.Struct<{
    readonly title: Schema.optionalKey<Schema.String>;
    readonly description: Schema.optionalKey<Schema.String>;
    readonly look: Schema.optionalKey<Schema.Codec<import("@effect-diagram/scene/Look").Override, unknown, never, never>>;
    readonly layout: Schema.optionalKey<Schema.Codec<import("@effect-diagram/layout/Layout").Settings, import("@effect-diagram/layout/Layout").Settings, never, never>>;
} & {
    axes: Schema.$Array<Schema.Struct<{
        id: Schema.String;
        label: Schema.optionalKey<Schema.String>;
    }>>;
    curves: Schema.$Array<Schema.Struct<{
        id: Schema.String;
        label: Schema.optionalKey<Schema.String>;
        values: Schema.$Array<Schema.Finite>;
    }>>;
    ticks: Schema.optionalKey<Schema.Int>;
    min: Schema.optionalKey<Schema.Finite>;
    max: Schema.optionalKey<Schema.Finite>;
    graticule: Schema.optionalKey<Schema.Literals<readonly ["circle", "polygon"]>>;
    legend: Schema.optionalKey<Schema.Boolean>;
    width: Schema.optionalKey<Schema.Finite>;
    height: Schema.optionalKey<Schema.Finite>;
}>;
export interface Radar extends M.Of<typeof _Model> {
}
export type Axis = typeof Axis.Type;
export type Curve = typeof Curve.Type;
export declare const Model: Schema.Codec<Radar, unknown>;
export {};
