/**
 * Quadrant chart, part 1 of 4: the model Schema. Points placed on a square by two measures from 0 to 1, in four
 * named quadrants, with words for each axis's two ends. Points are parts keyed by their label, so look rules and
 * layout rules address them. A point may take a radius and colours, its own or a named class's, as Mermaid's do:
 * a class carries a radius, which a look rule cannot.
 *
 * @since 1.0.0
 */
import * as M from "@effect-diagram/core/kit/Model";
import * as Schema from "effect/Schema";
export declare const Style: Schema.Struct<{
    radius: Schema.optionalKey<Schema.Finite>;
    color: Schema.optionalKey<Schema.String>;
    strokeColor: Schema.optionalKey<Schema.String>;
    strokeWidth: Schema.optionalKey<Schema.Finite>;
}>;
export declare const Point: Schema.Struct<{
    radius: Schema.optionalKey<Schema.Finite>;
    color: Schema.optionalKey<Schema.String>;
    strokeColor: Schema.optionalKey<Schema.String>;
    strokeWidth: Schema.optionalKey<Schema.Finite>;
    label: Schema.String;
    x: Schema.Finite;
    y: Schema.Finite;
    class: Schema.optionalKey<Schema.String>;
}>;
declare const _Model: Schema.Struct<{
    readonly title: Schema.optionalKey<Schema.String>;
    readonly description: Schema.optionalKey<Schema.String>;
    readonly look: Schema.optionalKey<Schema.Codec<import("@effect-diagram/scene/Look").Override, unknown, never, never>>;
    readonly layout: Schema.optionalKey<Schema.Codec<import("@effect-diagram/layout/Layout").Settings, import("@effect-diagram/layout/Layout").Settings, never, never>>;
} & {
    xAxis: Schema.optionalKey<Schema.Struct<{
        readonly low: Schema.optionalKey<Schema.String>;
        readonly high: Schema.optionalKey<Schema.String>;
    }>>;
    yAxis: Schema.optionalKey<Schema.Struct<{
        readonly low: Schema.optionalKey<Schema.String>;
        readonly high: Schema.optionalKey<Schema.String>;
    }>>;
    quadrants: Schema.optionalKey<Schema.Struct<{
        readonly topRight: Schema.optionalKey<Schema.String>;
        readonly topLeft: Schema.optionalKey<Schema.String>;
        readonly bottomLeft: Schema.optionalKey<Schema.String>;
        readonly bottomRight: Schema.optionalKey<Schema.String>;
    }>>;
    points: Schema.$Array<Schema.Struct<{
        radius: Schema.optionalKey<Schema.Finite>;
        color: Schema.optionalKey<Schema.String>;
        strokeColor: Schema.optionalKey<Schema.String>;
        strokeWidth: Schema.optionalKey<Schema.Finite>;
        label: Schema.String;
        x: Schema.Finite;
        y: Schema.Finite;
        class: Schema.optionalKey<Schema.String>;
    }>>;
    classes: Schema.optionalKey<Schema.$Record<Schema.String, Schema.Struct<{
        radius: Schema.optionalKey<Schema.Finite>;
        color: Schema.optionalKey<Schema.String>;
        strokeColor: Schema.optionalKey<Schema.String>;
        strokeWidth: Schema.optionalKey<Schema.Finite>;
    }>>>;
    width: Schema.optionalKey<Schema.Finite>;
    height: Schema.optionalKey<Schema.Finite>;
}>;
export interface QuadrantChart extends M.Of<typeof _Model> {
}
export type Point = typeof Point.Type;
export type Style = typeof Style.Type;
export declare const Model: Schema.Codec<QuadrantChart, unknown>;
export {};
