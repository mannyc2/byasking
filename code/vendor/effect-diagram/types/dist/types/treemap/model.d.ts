/**
 * Treemap, part 1 of 4: the model Schema. Sections and leaves as a flat list of nodes, each naming the section it
 * sits in, so every node is a part with an id, selectors, patches and drags. A node with nodes in it is a section,
 * as large as they are together; any other is a leaf, as large as its value. Nodes keep their order in the list.
 *
 * @since 1.0.0
 */
import * as M from "@effect-diagram/core/kit/Model";
import type * as Schema from "effect/Schema";
export declare const Node: Schema.Struct<{
    id: Schema.String;
    /** The name as written; absent, the id. */
    name: Schema.optionalKey<Schema.String>;
    parent: Schema.optionalKey<Schema.String>;
    value: Schema.optionalKey<Schema.Finite>;
    /** Class names for look rules (Mermaid's `:::class` and `classDef`). */
    class: Schema.optionalKey<Schema.String>;
}>;
declare const _Model: Schema.Struct<{
    readonly title: Schema.optionalKey<Schema.String>;
    readonly description: Schema.optionalKey<Schema.String>;
    readonly look: Schema.optionalKey<Schema.Codec<import("@effect-diagram/scene/Look").Override, unknown, never, never>>;
    readonly layout: Schema.optionalKey<Schema.Codec<import("@effect-diagram/layout/Layout").Settings, import("@effect-diagram/layout/Layout").Settings, never, never>>;
} & {
    nodes: Schema.$Array<Schema.Struct<{
        id: Schema.String;
        /** The name as written; absent, the id. */
        name: Schema.optionalKey<Schema.String>;
        parent: Schema.optionalKey<Schema.String>;
        value: Schema.optionalKey<Schema.Finite>;
        /** Class names for look rules (Mermaid's `:::class` and `classDef`). */
        class: Schema.optionalKey<Schema.String>;
    }>>;
    showValues: Schema.optionalKey<Schema.Boolean>;
    valueFormat: Schema.optionalKey<Schema.String>;
    width: Schema.optionalKey<Schema.Int>;
    height: Schema.optionalKey<Schema.Int>;
}>;
export interface Treemap extends M.Of<typeof _Model> {
}
export declare const Model: Schema.Codec<Treemap, unknown>;
export {};
