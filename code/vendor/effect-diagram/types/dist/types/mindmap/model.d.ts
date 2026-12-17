/**
 * Mind map, part 1 of 4: the model Schema. Ideas as a flat list of nodes, each naming the node it branches from, so
 * every idea is a part with an id, selectors, patches and drags. A node with no parent is a root: Mermaid holds one,
 * the model any number, each drawn as its own map. Children keep their order in the list.
 *
 * @since 1.0.0
 */
import * as M from "@effect-diagram/core/kit/Model";
import * as Schema from "effect/Schema";
/** Mermaid's six bracket shapes; no shape draws a branch as a pill and a leaf as its words. */
export declare const Shape: Schema.Literals<readonly ["rounded", "square", "circle", "cloud", "bang", "hexagon"]>;
export declare const Node: Schema.Struct<{
    shape: Schema.optionalKey<Schema.Literals<readonly ["rounded", "square", "circle", "cloud", "bang", "hexagon"]>>;
    /** An icon name (`fa fa-book`); kept and written back, not drawn. */
    icon: Schema.optionalKey<Schema.String>;
    class: Schema.optionalKey<Schema.String>;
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
    nodes: Schema.$Array<Schema.Struct<{
        shape: Schema.optionalKey<Schema.Literals<readonly ["rounded", "square", "circle", "cloud", "bang", "hexagon"]>>;
        /** An icon name (`fa fa-book`); kept and written back, not drawn. */
        icon: Schema.optionalKey<Schema.String>;
        class: Schema.optionalKey<Schema.String>;
        id: Schema.String;
        label: Schema.optionalKey<Schema.String>;
        parent: Schema.optionalKey<Schema.String>;
    }>>;
    /** Where a node's words wrap, in px (Mermaid's `maxNodeWidth`); absent, the look's wrap. */
    maxNodeWidth: Schema.optionalKey<Schema.Finite>;
}>;
export interface Mindmap extends M.Of<typeof _Model> {
}
export declare const Model: Schema.Codec<Mindmap, unknown>;
export {};
