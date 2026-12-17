/**
 * Sankey, part 1 of 4: the model Schema. Flows from one named node to another, drawn as bands whose thickness is the
 * flow, and nodes as bars as tall as what passes through them. Nodes are parts keyed by their name and links are
 * parts keyed `source->target` (`#2` for a repeat), so look rules and layout rules address both, and a node's column
 * is its distance from a node nothing flows into.
 *
 * @since 1.0.0
 */
import * as M from "@effect-diagram/core/kit/Model";
import type * as Schema from "effect/Schema";
export declare const Node: Schema.Struct<{
    name: Schema.String;
    color: Schema.optionalKey<Schema.String>;
}>;
export declare const Link: Schema.Struct<{
    source: Schema.String;
    target: Schema.String;
    value: Schema.Finite;
}>;
declare const _Model: Schema.Struct<{
    readonly title: Schema.optionalKey<Schema.String>;
    readonly description: Schema.optionalKey<Schema.String>;
    readonly look: Schema.optionalKey<Schema.Codec<import("@effect-diagram/scene/Look").Override, unknown, never, never>>;
    readonly layout: Schema.optionalKey<Schema.Codec<import("@effect-diagram/layout/Layout").Settings, import("@effect-diagram/layout/Layout").Settings, never, never>>;
} & {
    nodes: Schema.$Array<Schema.Struct<{
        name: Schema.String;
        color: Schema.optionalKey<Schema.String>;
    }>>;
    links: Schema.$Array<Schema.Struct<{
        source: Schema.String;
        target: Schema.String;
        value: Schema.Finite;
    }>>;
    width: Schema.optionalKey<Schema.Finite>;
    height: Schema.optionalKey<Schema.Finite>;
    nodeWidth: Schema.optionalKey<Schema.Finite>;
    nodePadding: Schema.optionalKey<Schema.Finite>;
    showValues: Schema.optionalKey<Schema.Boolean>;
    prefix: Schema.optionalKey<Schema.String>;
    suffix: Schema.optionalKey<Schema.String>;
    outlined: Schema.optionalKey<Schema.Boolean>;
    alignment: Schema.optionalKey<Schema.Literals<readonly ["justify", "left", "right", "center"]>>;
    linkColor: Schema.optionalKey<Schema.String>;
}>;
export interface Sankey extends M.Of<typeof _Model> {
}
export type Node = typeof Node.Type;
export type Link = typeof Link.Type;
export declare const Model: Schema.Codec<Sankey, unknown>;
export {};
