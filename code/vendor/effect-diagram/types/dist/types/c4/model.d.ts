/**
 * C4 diagram, part 1 of 4: the model Schema. The people, systems, containers and components of a piece of software,
 * the boundaries round them and the relations between them, at one of the C4 model's levels. Flowchart's shape: parts
 * annotated, layout and look in the model; Mermaid's `UpdateElementStyle` and `UpdateRelStyle` lines are look rules,
 * and its `UpdateLayoutConfig` the elements and boundaries a row holds.
 *
 * @since 1.0.0
 */
import * as M from "@effect-diagram/core/kit/Model";
import * as Schema from "effect/Schema";
/** Which of the C4 model's diagrams it is: how much it shows. */
export declare const Level: Schema.Literals<readonly ["context", "container", "component", "dynamic", "deployment"]>;
/** What an element is in the software's own terms. */
export declare const Kind: Schema.Literals<readonly ["person", "system", "container", "component"]>;
export declare const Element: Schema.Struct<{
    id: Schema.String;
    label: Schema.optionalKey<Schema.String>;
    kind: Schema.Literals<readonly ["person", "system", "container", "component"]>;
    /** A database is drawn as a cylinder and a queue as a tube; absent, a card. */
    variant: Schema.optionalKey<Schema.Literals<readonly ["database", "queue"]>>;
    /** Outside the software the diagram is about. */
    external: Schema.optionalKey<Schema.Boolean>;
    technology: Schema.optionalKey<Schema.String>;
    description: Schema.optionalKey<Schema.String>;
    /** Tags, comma between. */
    tags: Schema.optionalKey<Schema.String>;
    link: Schema.optionalKey<Schema.String>;
    boundary: Schema.optionalKey<Schema.String>;
}>;
export declare const Boundary: Schema.Struct<{
    id: Schema.String;
    label: Schema.optionalKey<Schema.String>;
    /** What it encloses; absent, a plain `Boundary`. */
    kind: Schema.optionalKey<Schema.Literals<readonly ["enterprise", "system", "container", "node", "node-left", "node-right"]>>;
    technology: Schema.optionalKey<Schema.String>;
    description: Schema.optionalKey<Schema.String>;
    tags: Schema.optionalKey<Schema.String>;
    link: Schema.optionalKey<Schema.String>;
    boundary: Schema.optionalKey<Schema.String>;
}>;
export declare const Relation: Schema.Struct<{
    label: Schema.optionalKey<Schema.String>;
    technology: Schema.optionalKey<Schema.String>;
    description: Schema.optionalKey<Schema.String>;
    /** As written: `up`, `down`, `left`, `right`, `back`, or `both`; absent, `Rel`. */
    way: Schema.optionalKey<Schema.Literals<readonly ["up", "down", "left", "right", "back", "both"]>>;
    from: Schema.String;
    to: Schema.String;
    /** Optional: a relation without an id is keyed `from->to` (`#2` for repeats). */
    id: Schema.optionalKey<Schema.String>;
}>;
declare const _Model: Schema.Struct<{
    readonly title: Schema.optionalKey<Schema.String>;
    readonly description: Schema.optionalKey<Schema.String>;
    readonly look: Schema.optionalKey<Schema.Codec<import("@effect-diagram/scene/Look").Override, unknown, never, never>>;
    readonly layout: Schema.optionalKey<Schema.Codec<import("@effect-diagram/layout/Layout").Settings, import("@effect-diagram/layout/Layout").Settings, never, never>>;
} & {
    /** Absent, `context`. */
    level: Schema.optionalKey<Schema.Literals<readonly ["context", "container", "component", "dynamic", "deployment"]>>;
    /** The elements a row of a frame holds; absent, 4. */
    elementsInRow: Schema.optionalKey<Schema.Int>;
    /** The boundaries a row of a frame holds; absent, 2. */
    boundariesInRow: Schema.optionalKey<Schema.Int>;
    elements: Schema.$Array<Schema.Struct<{
        id: Schema.String;
        label: Schema.optionalKey<Schema.String>;
        kind: Schema.Literals<readonly ["person", "system", "container", "component"]>;
        /** A database is drawn as a cylinder and a queue as a tube; absent, a card. */
        variant: Schema.optionalKey<Schema.Literals<readonly ["database", "queue"]>>;
        /** Outside the software the diagram is about. */
        external: Schema.optionalKey<Schema.Boolean>;
        technology: Schema.optionalKey<Schema.String>;
        description: Schema.optionalKey<Schema.String>;
        /** Tags, comma between. */
        tags: Schema.optionalKey<Schema.String>;
        link: Schema.optionalKey<Schema.String>;
        boundary: Schema.optionalKey<Schema.String>;
    }>>;
    boundaries: Schema.optionalKey<Schema.$Array<Schema.Struct<{
        id: Schema.String;
        label: Schema.optionalKey<Schema.String>;
        /** What it encloses; absent, a plain `Boundary`. */
        kind: Schema.optionalKey<Schema.Literals<readonly ["enterprise", "system", "container", "node", "node-left", "node-right"]>>;
        technology: Schema.optionalKey<Schema.String>;
        description: Schema.optionalKey<Schema.String>;
        tags: Schema.optionalKey<Schema.String>;
        link: Schema.optionalKey<Schema.String>;
        boundary: Schema.optionalKey<Schema.String>;
    }>>>;
    relations: Schema.$Array<Schema.Struct<{
        label: Schema.optionalKey<Schema.String>;
        technology: Schema.optionalKey<Schema.String>;
        description: Schema.optionalKey<Schema.String>;
        /** As written: `up`, `down`, `left`, `right`, `back`, or `both`; absent, `Rel`. */
        way: Schema.optionalKey<Schema.Literals<readonly ["up", "down", "left", "right", "back", "both"]>>;
        from: Schema.String;
        to: Schema.String;
        /** Optional: a relation without an id is keyed `from->to` (`#2` for repeats). */
        id: Schema.optionalKey<Schema.String>;
    }>>;
}>;
export interface C4Diagram extends M.Of<typeof _Model> {
}
export declare const Model: Schema.Codec<C4Diagram, unknown>;
export {};
