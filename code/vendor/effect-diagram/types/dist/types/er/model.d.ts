/**
 * Entity-relationship diagram, part 1 of 4: the model Schema. Entities with their attributes, relationships that say
 * how many of each end take part (the crow's-foot marks), and frames that hold entities. Flowchart's shape: parts
 * annotated, layout and look in the model; Mermaid's `classDef` and `style` lines are look rules, `direction` is
 * `layout.direction` (a frame's, a `Group` rule).
 *
 * @since 1.0.0
 */
import * as M from "@effect-diagram/core/kit/Model";
import * as Schema from "effect/Schema";
/** How many of an end take part: exactly one, zero or one, zero or more, one or more, or the parent (`u`). */
export declare const Cardinality: Schema.Literals<readonly ["only-one", "zero-or-one", "zero-or-more", "one-or-more", "parent"]>;
export declare const Attribute: Schema.Struct<{
    /** Its type as written: `string`, `int`, `string(99)`. */
    type: Schema.String;
    name: Schema.String;
    /** PK for a primary key, FK a foreign one, UK a unique one. */
    keys: Schema.optionalKey<Schema.$Array<Schema.Literals<readonly ["PK", "FK", "UK"]>>>;
    comment: Schema.optionalKey<Schema.String>;
}>;
export declare const Entity: Schema.Struct<{
    id: Schema.String;
    /** The name drawn, when not the id: `p[Person]`, or a quoted name an id cannot hold. */
    label: Schema.optionalKey<Schema.String>;
    attributes: Schema.optionalKey<Schema.$Array<Schema.Struct<{
        /** Its type as written: `string`, `int`, `string(99)`. */
        type: Schema.String;
        name: Schema.String;
        /** PK for a primary key, FK a foreign one, UK a unique one. */
        keys: Schema.optionalKey<Schema.$Array<Schema.Literals<readonly ["PK", "FK", "UK"]>>>;
        comment: Schema.optionalKey<Schema.String>;
    }>>>;
    /** The frame it is in. */
    frame: Schema.optionalKey<Schema.String>;
    class: Schema.optionalKey<Schema.String>;
}>;
export declare const Relationship: Schema.Struct<{
    /** How many of `from` take part: the mark at its end. */
    fromCardinality: Schema.Literals<readonly ["only-one", "zero-or-one", "zero-or-more", "one-or-more", "parent"]>;
    toCardinality: Schema.Literals<readonly ["only-one", "zero-or-one", "zero-or-more", "one-or-more", "parent"]>;
    label: Schema.optionalKey<Schema.String>;
    /** false draws the line dashed: the child is known without the parent (Mermaid's `..`); absent is true. */
    identifying: Schema.optionalKey<Schema.Boolean>;
    from: Schema.String;
    to: Schema.String;
}>;
export declare const Frame: Schema.Struct<{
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
    entities: Schema.$Array<Schema.Struct<{
        id: Schema.String;
        /** The name drawn, when not the id: `p[Person]`, or a quoted name an id cannot hold. */
        label: Schema.optionalKey<Schema.String>;
        attributes: Schema.optionalKey<Schema.$Array<Schema.Struct<{
            /** Its type as written: `string`, `int`, `string(99)`. */
            type: Schema.String;
            name: Schema.String;
            /** PK for a primary key, FK a foreign one, UK a unique one. */
            keys: Schema.optionalKey<Schema.$Array<Schema.Literals<readonly ["PK", "FK", "UK"]>>>;
            comment: Schema.optionalKey<Schema.String>;
        }>>>;
        /** The frame it is in. */
        frame: Schema.optionalKey<Schema.String>;
        class: Schema.optionalKey<Schema.String>;
    }>>;
    relationships: Schema.$Array<Schema.Struct<{
        /** How many of `from` take part: the mark at its end. */
        fromCardinality: Schema.Literals<readonly ["only-one", "zero-or-one", "zero-or-more", "one-or-more", "parent"]>;
        toCardinality: Schema.Literals<readonly ["only-one", "zero-or-one", "zero-or-more", "one-or-more", "parent"]>;
        label: Schema.optionalKey<Schema.String>;
        /** false draws the line dashed: the child is known without the parent (Mermaid's `..`); absent is true. */
        identifying: Schema.optionalKey<Schema.Boolean>;
        from: Schema.String;
        to: Schema.String;
    }>>;
    frames: Schema.optionalKey<Schema.$Array<Schema.Struct<{
        id: Schema.String;
        label: Schema.optionalKey<Schema.String>;
        parent: Schema.optionalKey<Schema.String>;
    }>>>;
}>;
export interface ErDiagram extends M.Of<typeof _Model> {
}
export declare const Model: Schema.Codec<ErDiagram, unknown>;
export {};
