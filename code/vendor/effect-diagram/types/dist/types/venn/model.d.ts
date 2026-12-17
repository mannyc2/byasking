/**
 * Venn diagram, part 1 of 4: the model Schema. Sets drawn as circles whose areas are their sizes, the overlaps where
 * they meet, and short texts written inside a set or an overlap. Sets and texts are parts keyed by their ids, and
 * overlaps by their place (`#0`), so look rules and layout rules address them. Styles stay as Mermaid writes them,
 * CSS on the ids they name, since a style names a region by its sets.
 *
 * @since 1.0.0
 */
import * as M from "@effect-diagram/core/kit/Model";
import * as Schema from "effect/Schema";
export declare const VennSet: Schema.Struct<{
    id: Schema.String;
    label: Schema.optionalKey<Schema.String>;
    size: Schema.optionalKey<Schema.Finite>;
}>;
export declare const Overlap: Schema.Struct<{
    sets: Schema.$Array<Schema.String>;
    label: Schema.optionalKey<Schema.String>;
    size: Schema.optionalKey<Schema.Finite>;
}>;
export declare const Text: Schema.Struct<{
    id: Schema.String;
    label: Schema.optionalKey<Schema.String>;
    in: Schema.$Array<Schema.String>;
}>;
export declare const Rule: Schema.Struct<{
    on: Schema.$Array<Schema.String>;
    style: Schema.$Record<Schema.String, Schema.String>;
}>;
declare const _Model: Schema.Struct<{
    readonly title: Schema.optionalKey<Schema.String>;
    readonly description: Schema.optionalKey<Schema.String>;
    readonly look: Schema.optionalKey<Schema.Codec<import("@effect-diagram/scene/Look").Override, unknown, never, never>>;
    readonly layout: Schema.optionalKey<Schema.Codec<import("@effect-diagram/layout/Layout").Settings, import("@effect-diagram/layout/Layout").Settings, never, never>>;
} & {
    sets: Schema.$Array<Schema.Struct<{
        id: Schema.String;
        label: Schema.optionalKey<Schema.String>;
        size: Schema.optionalKey<Schema.Finite>;
    }>>;
    overlaps: Schema.optionalKey<Schema.$Array<Schema.Struct<{
        sets: Schema.$Array<Schema.String>;
        label: Schema.optionalKey<Schema.String>;
        size: Schema.optionalKey<Schema.Finite>;
    }>>>;
    texts: Schema.optionalKey<Schema.$Array<Schema.Struct<{
        id: Schema.String;
        label: Schema.optionalKey<Schema.String>;
        in: Schema.$Array<Schema.String>;
    }>>>;
    styles: Schema.optionalKey<Schema.$Array<Schema.Struct<{
        on: Schema.$Array<Schema.String>;
        style: Schema.$Record<Schema.String, Schema.String>;
    }>>>;
}>;
export interface Venn extends M.Of<typeof _Model> {
}
export type VennSet = typeof VennSet.Type;
export type Overlap = typeof Overlap.Type;
export type Text = typeof Text.Type;
export type Rule = typeof Rule.Type;
export declare const Model: Schema.Codec<Venn, unknown>;
export {};
