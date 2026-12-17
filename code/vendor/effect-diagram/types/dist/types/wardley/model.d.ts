/**
 * Wardley map, part 1 of 4: the model Schema. Components placed by how visible they are to the user (up, 0 to 100)
 * and how far they have evolved (right, 0 at genesis to 100 at commodity), joined by what each needs. A part of a
 * pipeline names its pipeline's component; a component heading somewhere says where (`evolve`). Notes, numbered
 * annotations and the forces that speed or slow evolution sit on the map at their own places.
 *
 * @since 1.0.0
 */
import * as M from "@effect-diagram/core/kit/Model";
import * as Schema from "effect/Schema";
export declare const Sourcing: Schema.Literals<readonly ["build", "buy", "outsource", "market"]>;
export declare const Node: Schema.Struct<{
    /** The component whose pipeline this is a part of: drawn in its box, at its own evolution. */
    pipeline: Schema.optionalKey<Schema.String>;
    /** Where it is heading: drawn as a dashed arrow to its evolution then. */
    evolve: Schema.optionalKey<Schema.Finite>;
    /** It resists change: a bar beside it. */
    inertia: Schema.optionalKey<Schema.Boolean>;
    sourcing: Schema.optionalKey<Schema.Literals<readonly ["build", "buy", "outsource", "market"]>>;
    /** Moves the label from the dot, in px (Mermaid's `label [x, y]`). */
    labelOffset: Schema.optionalKey<Schema.Struct<{
        readonly x: Schema.Finite;
        readonly y: Schema.Finite;
    }>>;
    visibility: Schema.Finite;
    evolution: Schema.Finite;
    id: Schema.String;
    label: Schema.optionalKey<Schema.String>;
    /** An anchor is the user need the map starts from; absent, a component. */
    kind: Schema.optionalKey<Schema.Literals<readonly ["anchor", "component"]>>;
}>;
export declare const Link: Schema.Struct<{
    label: Schema.optionalKey<Schema.String>;
    dashed: Schema.optionalKey<Schema.Boolean>;
    /** Which way what it carries moves: arrowheads at `to`, at `from`, or both. */
    flow: Schema.optionalKey<Schema.Literals<readonly ["forward", "backward", "bidirectional"]>>;
    from: Schema.String;
    to: Schema.String;
    /** Optional: a link without an id is keyed `from->to` (`#2` for repeats). */
    id: Schema.optionalKey<Schema.String>;
}>;
declare const _Model: Schema.Struct<{
    readonly title: Schema.optionalKey<Schema.String>;
    readonly description: Schema.optionalKey<Schema.String>;
    readonly look: Schema.optionalKey<Schema.Codec<import("@effect-diagram/scene/Look").Override, unknown, never, never>>;
    readonly layout: Schema.optionalKey<Schema.Codec<import("@effect-diagram/layout/Layout").Settings, import("@effect-diagram/layout/Layout").Settings, never, never>>;
} & {
    nodes: Schema.$Array<Schema.Struct<{
        /** The component whose pipeline this is a part of: drawn in its box, at its own evolution. */
        pipeline: Schema.optionalKey<Schema.String>;
        /** Where it is heading: drawn as a dashed arrow to its evolution then. */
        evolve: Schema.optionalKey<Schema.Finite>;
        /** It resists change: a bar beside it. */
        inertia: Schema.optionalKey<Schema.Boolean>;
        sourcing: Schema.optionalKey<Schema.Literals<readonly ["build", "buy", "outsource", "market"]>>;
        /** Moves the label from the dot, in px (Mermaid's `label [x, y]`). */
        labelOffset: Schema.optionalKey<Schema.Struct<{
            readonly x: Schema.Finite;
            readonly y: Schema.Finite;
        }>>;
        visibility: Schema.Finite;
        evolution: Schema.Finite;
        id: Schema.String;
        label: Schema.optionalKey<Schema.String>;
        /** An anchor is the user need the map starts from; absent, a component. */
        kind: Schema.optionalKey<Schema.Literals<readonly ["anchor", "component"]>>;
    }>>;
    links: Schema.$Array<Schema.Struct<{
        label: Schema.optionalKey<Schema.String>;
        dashed: Schema.optionalKey<Schema.Boolean>;
        /** Which way what it carries moves: arrowheads at `to`, at `from`, or both. */
        flow: Schema.optionalKey<Schema.Literals<readonly ["forward", "backward", "bidirectional"]>>;
        from: Schema.String;
        to: Schema.String;
        /** Optional: a link without an id is keyed `from->to` (`#2` for repeats). */
        id: Schema.optionalKey<Schema.String>;
    }>>;
    notes: Schema.optionalKey<Schema.$Array<Schema.Struct<{
        readonly id: Schema.optionalKey<Schema.String>;
    } & {
        text: Schema.String;
    } & {
        visibility: Schema.Finite;
        evolution: Schema.Finite;
    }>>>;
    annotations: Schema.optionalKey<Schema.$Array<Schema.Struct<{
        readonly id: Schema.optionalKey<Schema.String>;
    } & {
        number: Schema.Int;
        text: Schema.optionalKey<Schema.String>;
    } & {
        visibility: Schema.Finite;
        evolution: Schema.Finite;
    }>>>;
    /** Where the list of annotations goes; under the map when absent. */
    annotationsAt: Schema.optionalKey<Schema.Struct<{
        visibility: Schema.Finite;
        evolution: Schema.Finite;
    }>>;
    /** Arrows that speed evolution (accelerators) or slow it. */
    forces: Schema.optionalKey<Schema.$Array<Schema.Struct<{
        readonly id: Schema.optionalKey<Schema.String>;
    } & {
        name: Schema.String;
        slows: Schema.optionalKey<Schema.Boolean>;
    } & {
        visibility: Schema.Finite;
        evolution: Schema.Finite;
    }>>>;
    /** The stages of evolution across the bottom, each ending at `boundary` (0 to 1) when every one says; absent, the usual four. */
    stages: Schema.optionalKey<Schema.$Array<Schema.Struct<{
        readonly name: Schema.String;
        readonly boundary: Schema.optionalKey<Schema.Finite>;
    }>>>;
    /** The map's size in px, margins included (Mermaid's `size`); absent, 900 by 600. */
    size: Schema.optionalKey<Schema.Struct<{
        readonly width: Schema.Finite;
        readonly height: Schema.Finite;
    }>>;
    showGrid: Schema.optionalKey<Schema.Boolean>;
}>;
export interface Wardley extends M.Of<typeof _Model> {
}
export declare const Model: Schema.Codec<Wardley, unknown>;
export {};
