/**
 * Block diagram, part 1 of 4: the model Schema. Blocks in rows and columns: a grid of so many columns (all in one
 * row when unset) filled in order, each block spanning one column or more, spaces as empty cells, groups as blocks
 * holding a grid of their own, arrow blocks pointing ways, and edges between blocks. Flowchart's shape: parts
 * annotated, layout and look in the model; Mermaid's `style`, `classDef` and `class` lines are look rules and a
 * block's class.
 *
 * @since 1.0.0
 */
import * as M from "@effect-diagram/core/kit/Model";
import * as Schema from "effect/Schema";
/** The shapes the look draws by name that Mermaid's block brackets stand for; absent is a box. */
export declare const Shape: Schema.Literals<readonly ["round", "stadium", "subroutine", "cylinder", "circle", "dbl-circ", "odd", "diamond", "hexagon", "parallelogram", "lean-l", "trap-b", "trap-t"]>;
/** A way an arrow block points: right, left, up, down, or x and y for both ways along an axis. */
export declare const Way: Schema.Literals<readonly ["right", "left", "up", "down", "x", "y"]>;
export declare const Block: Schema.Struct<{
    /** Absent on a space. */
    id: Schema.optionalKey<Schema.String>;
    /** A space (empty cells) or a group (a block holding a grid of its own); absent, a block. */
    kind: Schema.optionalKey<Schema.Literals<readonly ["space", "group"]>>;
    label: Schema.optionalKey<Schema.String>;
    shape: Schema.optionalKey<Schema.Literals<readonly ["round", "stadium", "subroutine", "cylinder", "circle", "dbl-circ", "odd", "diamond", "hexagon", "parallelogram", "lean-l", "trap-b", "trap-t"]>>;
    /** An arrow block's ways; absent, not an arrow. */
    points: Schema.optionalKey<Schema.$Array<Schema.Literals<readonly ["right", "left", "up", "down", "x", "y"]>>>;
    /** The columns it spans; absent, one. */
    span: Schema.optionalKey<Schema.Int>;
    /** A group's columns; absent, its blocks in one row. */
    columns: Schema.optionalKey<Schema.Int>;
    /** The group it sits in; absent, the top grid. */
    parent: Schema.optionalKey<Schema.String>;
    class: Schema.optionalKey<Schema.String>;
}>;
export declare const Edge: Schema.Struct<{
    label: Schema.optionalKey<Schema.String>;
    line: Schema.optionalKey<Schema.Literals<readonly ["solid", "dotted", "thick"]>>;
    /** The end at `to`; absent is an arrow. */
    head: Schema.optionalKey<Schema.Literals<readonly ["arrow", "none"]>>;
    /** The end at `from`; absent is none. */
    tail: Schema.optionalKey<Schema.Literals<readonly ["arrow", "none"]>>;
    from: Schema.String;
    to: Schema.String;
    /** Optional: an edge without an id is keyed `from->to` (`#2` for repeats). */
    id: Schema.optionalKey<Schema.String>;
}>;
declare const _Model: Schema.Struct<{
    readonly title: Schema.optionalKey<Schema.String>;
    readonly description: Schema.optionalKey<Schema.String>;
    readonly look: Schema.optionalKey<Schema.Codec<import("@effect-diagram/scene/Look").Override, unknown, never, never>>;
    readonly layout: Schema.optionalKey<Schema.Codec<import("@effect-diagram/layout/Layout").Settings, import("@effect-diagram/layout/Layout").Settings, never, never>>;
} & {
    /** The top grid's columns; absent, its blocks in one row. */
    columns: Schema.optionalKey<Schema.Int>;
    blocks: Schema.$Array<Schema.Struct<{
        /** Absent on a space. */
        id: Schema.optionalKey<Schema.String>;
        /** A space (empty cells) or a group (a block holding a grid of its own); absent, a block. */
        kind: Schema.optionalKey<Schema.Literals<readonly ["space", "group"]>>;
        label: Schema.optionalKey<Schema.String>;
        shape: Schema.optionalKey<Schema.Literals<readonly ["round", "stadium", "subroutine", "cylinder", "circle", "dbl-circ", "odd", "diamond", "hexagon", "parallelogram", "lean-l", "trap-b", "trap-t"]>>;
        /** An arrow block's ways; absent, not an arrow. */
        points: Schema.optionalKey<Schema.$Array<Schema.Literals<readonly ["right", "left", "up", "down", "x", "y"]>>>;
        /** The columns it spans; absent, one. */
        span: Schema.optionalKey<Schema.Int>;
        /** A group's columns; absent, its blocks in one row. */
        columns: Schema.optionalKey<Schema.Int>;
        /** The group it sits in; absent, the top grid. */
        parent: Schema.optionalKey<Schema.String>;
        class: Schema.optionalKey<Schema.String>;
    }>>;
    edges: Schema.$Array<Schema.Struct<{
        label: Schema.optionalKey<Schema.String>;
        line: Schema.optionalKey<Schema.Literals<readonly ["solid", "dotted", "thick"]>>;
        /** The end at `to`; absent is an arrow. */
        head: Schema.optionalKey<Schema.Literals<readonly ["arrow", "none"]>>;
        /** The end at `from`; absent is none. */
        tail: Schema.optionalKey<Schema.Literals<readonly ["arrow", "none"]>>;
        from: Schema.String;
        to: Schema.String;
        /** Optional: an edge without an id is keyed `from->to` (`#2` for repeats). */
        id: Schema.optionalKey<Schema.String>;
    }>>;
}>;
export interface BlockDiagram extends M.Of<typeof _Model> {
}
export declare const Model: Schema.Codec<BlockDiagram, unknown>;
export {};
