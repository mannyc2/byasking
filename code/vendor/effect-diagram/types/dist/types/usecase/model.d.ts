/**
 * Use case diagram, part 1 of 4: the model Schema. Actors and the use cases they take part in, system boundaries
 * round them, JSON data, notes, and the relationships between them: associations, includes, extends and
 * generalizations. Flowchart's shape: parts annotated, layout and look in the model; Mermaid's `classDef` and `style`
 * lines are look rules, `direction` is `layout.direction`.
 *
 * @since 1.0.0
 */
import * as M from "@effect-diagram/core/kit/Model";
import * as Schema from "effect/Schema";
/** A line's end: an arrow, nothing, a circle or a cross. */
export declare const End: Schema.Literals<readonly ["arrow", "none", "circle", "cross"]>;
export declare const Actor: Schema.Struct<{
    id: Schema.String;
    label: Schema.optionalKey<Schema.String>;
    /** The figure: absent, a stick figure; `hollow`, a person outlined; `awesome`, a person filled. */
    kind: Schema.optionalKey<Schema.Literals<readonly ["hollow", "awesome"]>>;
    /** An icon's name, `fa:user` (Mermaid's `icon:`); drawn as the stick figure. */
    icon: Schema.optionalKey<Schema.String>;
    /** A business actor: its figure struck through. */
    business: Schema.optionalKey<Schema.Boolean>;
    /** Drawn in guillemets over the label: `Employee`. */
    stereotype: Schema.optionalKey<Schema.String>;
    boundary: Schema.optionalKey<Schema.String>;
    class: Schema.optionalKey<Schema.String>;
}>;
export declare const UseCase: Schema.Struct<{
    id: Schema.String;
    label: Schema.optionalKey<Schema.String>;
    /** Absent is an ellipse. */
    shape: Schema.optionalKey<Schema.Literals<readonly ["rect"]>>;
    /** A business use case: its ellipse struck through. */
    business: Schema.optionalKey<Schema.Boolean>;
    stereotype: Schema.optionalKey<Schema.String>;
    boundary: Schema.optionalKey<Schema.String>;
    class: Schema.optionalKey<Schema.String>;
}>;
export declare const Boundary: Schema.Struct<{
    id: Schema.String;
    label: Schema.optionalKey<Schema.String>;
    /** Absent is a system's box. */
    kind: Schema.optionalKey<Schema.Literals<readonly ["package"]>>;
    class: Schema.optionalKey<Schema.String>;
}>;
export declare const Data: Schema.Struct<{
    id: Schema.String;
    /** A JSON object, drawn as its keys and values. */
    json: Schema.$Record<Schema.String, Schema.Codec<Schema.Json, Schema.Json, never, never>>;
    class: Schema.optionalKey<Schema.String>;
}>;
export declare const Note: Schema.Struct<{
    id: Schema.String;
    text: Schema.String;
    for: Schema.optionalKey<Schema.String>;
}>;
export declare const Relationship: Schema.Struct<{
    /** Absent is an association. */
    type: Schema.optionalKey<Schema.Literals<readonly ["include", "extend", "generalization"]>>;
    label: Schema.optionalKey<Schema.String>;
    /** The end at `to`; absent is an arrow, a hollow triangle for a generalization. */
    head: Schema.optionalKey<Schema.Literals<readonly ["arrow", "none", "circle", "cross"]>>;
    /** The end at `from`; absent is none. */
    tail: Schema.optionalKey<Schema.Literals<readonly ["arrow", "none", "circle", "cross"]>>;
    /** The fewest ranks it spans (Mermaid's extra dashes); absent is one. */
    length: Schema.optionalKey<Schema.Int>;
    class: Schema.optionalKey<Schema.String>;
    from: Schema.String;
    to: Schema.String;
    /** Optional: a relationship without an id is keyed `from->to` (`#2` for repeats). */
    id: Schema.optionalKey<Schema.String>;
}>;
declare const _Model: Schema.Struct<{
    readonly title: Schema.optionalKey<Schema.String>;
    readonly description: Schema.optionalKey<Schema.String>;
    readonly look: Schema.optionalKey<Schema.Codec<import("@effect-diagram/scene/Look").Override, unknown, never, never>>;
    readonly layout: Schema.optionalKey<Schema.Codec<import("@effect-diagram/layout/Layout").Settings, import("@effect-diagram/layout/Layout").Settings, never, never>>;
} & {
    actors: Schema.optionalKey<Schema.$Array<Schema.Struct<{
        id: Schema.String;
        label: Schema.optionalKey<Schema.String>;
        /** The figure: absent, a stick figure; `hollow`, a person outlined; `awesome`, a person filled. */
        kind: Schema.optionalKey<Schema.Literals<readonly ["hollow", "awesome"]>>;
        /** An icon's name, `fa:user` (Mermaid's `icon:`); drawn as the stick figure. */
        icon: Schema.optionalKey<Schema.String>;
        /** A business actor: its figure struck through. */
        business: Schema.optionalKey<Schema.Boolean>;
        /** Drawn in guillemets over the label: `Employee`. */
        stereotype: Schema.optionalKey<Schema.String>;
        boundary: Schema.optionalKey<Schema.String>;
        class: Schema.optionalKey<Schema.String>;
    }>>>;
    useCases: Schema.$Array<Schema.Struct<{
        id: Schema.String;
        label: Schema.optionalKey<Schema.String>;
        /** Absent is an ellipse. */
        shape: Schema.optionalKey<Schema.Literals<readonly ["rect"]>>;
        /** A business use case: its ellipse struck through. */
        business: Schema.optionalKey<Schema.Boolean>;
        stereotype: Schema.optionalKey<Schema.String>;
        boundary: Schema.optionalKey<Schema.String>;
        class: Schema.optionalKey<Schema.String>;
    }>>;
    boundaries: Schema.optionalKey<Schema.$Array<Schema.Struct<{
        id: Schema.String;
        label: Schema.optionalKey<Schema.String>;
        /** Absent is a system's box. */
        kind: Schema.optionalKey<Schema.Literals<readonly ["package"]>>;
        class: Schema.optionalKey<Schema.String>;
    }>>>;
    data: Schema.optionalKey<Schema.$Array<Schema.Struct<{
        id: Schema.String;
        /** A JSON object, drawn as its keys and values. */
        json: Schema.$Record<Schema.String, Schema.Codec<Schema.Json, Schema.Json, never, never>>;
        class: Schema.optionalKey<Schema.String>;
    }>>>;
    notes: Schema.optionalKey<Schema.$Array<Schema.Struct<{
        id: Schema.String;
        text: Schema.String;
        for: Schema.optionalKey<Schema.String>;
    }>>>;
    relationships: Schema.$Array<Schema.Struct<{
        /** Absent is an association. */
        type: Schema.optionalKey<Schema.Literals<readonly ["include", "extend", "generalization"]>>;
        label: Schema.optionalKey<Schema.String>;
        /** The end at `to`; absent is an arrow, a hollow triangle for a generalization. */
        head: Schema.optionalKey<Schema.Literals<readonly ["arrow", "none", "circle", "cross"]>>;
        /** The end at `from`; absent is none. */
        tail: Schema.optionalKey<Schema.Literals<readonly ["arrow", "none", "circle", "cross"]>>;
        /** The fewest ranks it spans (Mermaid's extra dashes); absent is one. */
        length: Schema.optionalKey<Schema.Int>;
        class: Schema.optionalKey<Schema.String>;
        from: Schema.String;
        to: Schema.String;
        /** Optional: a relationship without an id is keyed `from->to` (`#2` for repeats). */
        id: Schema.optionalKey<Schema.String>;
    }>>;
}>;
export interface UseCaseDiagram extends M.Of<typeof _Model> {
}
export declare const Model: Schema.Codec<UseCaseDiagram, unknown>;
export {};
