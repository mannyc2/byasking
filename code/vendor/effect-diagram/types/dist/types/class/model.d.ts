/**
 * Class diagram, part 1 of 4: the model Schema. Classes with their members as written, relations whose ends say
 * what they are (a triangle for inheritance, a diamond for aggregation, a filled one for composition), namespaces
 * that hold classes, and notes. Flowchart's shape: parts annotated, layout and look in the model; Mermaid's
 * `classDef` and `style` lines are look rules, `direction` is `layout.direction`.
 *
 * @since 1.0.0
 */
import * as M from "@effect-diagram/core/kit/Model";
import * as Schema from "effect/Schema";
/** What a relation's end is drawn as: none, an arrow, a triangle (inheritance), a diamond, or a filled one. */
export declare const End: Schema.Literals<readonly ["none", "arrow", "triangle", "diamond", "filled-diamond"]>;
export declare const Class: Schema.Struct<{
    id: Schema.String;
    /** The name drawn, when not the id (`class A["A label"]`, a name in backticks). */
    label: Schema.optionalKey<Schema.String>;
    /** The type a generic class takes: `Shape` in `Square~Shape~`. */
    generic: Schema.optionalKey<Schema.String>;
    /** Words drawn in guillemets over the name: `interface`, `enumeration`. */
    annotations: Schema.optionalKey<Schema.$Array<Schema.String>>;
    /** Attributes and methods as written (`+String name`, `+deposit(amount) bool`); one with `(` is a method. */
    members: Schema.optionalKey<Schema.$Array<Schema.String>>;
    /** A lollipop is the open circle an interface is drawn as, its label beside it. */
    kind: Schema.optionalKey<Schema.Literals<readonly ["lollipop"]>>;
    namespace: Schema.optionalKey<Schema.String>;
    class: Schema.optionalKey<Schema.String>;
    link: Schema.optionalKey<Schema.String>;
}>;
export declare const Relation: Schema.Struct<{
    /** The end at `to`; absent is none. */
    head: Schema.optionalKey<Schema.Literals<readonly ["none", "arrow", "triangle", "diamond", "filled-diamond"]>>;
    /** The end at `from`; absent is none. */
    tail: Schema.optionalKey<Schema.Literals<readonly ["none", "arrow", "triangle", "diamond", "filled-diamond"]>>;
    /** Dashed for a dependency or a realization; absent is solid. */
    line: Schema.optionalKey<Schema.Literals<readonly ["solid", "dashed"]>>;
    label: Schema.optionalKey<Schema.String>;
    /** Counts beside the ends: `1`, `0..*`, `many`. */
    fromLabel: Schema.optionalKey<Schema.String>;
    toLabel: Schema.optionalKey<Schema.String>;
    from: Schema.String;
    to: Schema.String;
}>;
export declare const Namespace: Schema.Struct<{
    id: Schema.String;
    label: Schema.optionalKey<Schema.String>;
    parent: Schema.optionalKey<Schema.String>;
}>;
export declare const Note: Schema.Struct<{
    id: Schema.String;
    text: Schema.String;
    for: Schema.optionalKey<Schema.String>;
}>;
declare const _Model: Schema.Struct<{
    readonly title: Schema.optionalKey<Schema.String>;
    readonly description: Schema.optionalKey<Schema.String>;
    readonly look: Schema.optionalKey<Schema.Codec<import("@effect-diagram/scene/Look").Override, unknown, never, never>>;
    readonly layout: Schema.optionalKey<Schema.Codec<import("@effect-diagram/layout/Layout").Settings, import("@effect-diagram/layout/Layout").Settings, never, never>>;
} & {
    classes: Schema.$Array<Schema.Struct<{
        id: Schema.String;
        /** The name drawn, when not the id (`class A["A label"]`, a name in backticks). */
        label: Schema.optionalKey<Schema.String>;
        /** The type a generic class takes: `Shape` in `Square~Shape~`. */
        generic: Schema.optionalKey<Schema.String>;
        /** Words drawn in guillemets over the name: `interface`, `enumeration`. */
        annotations: Schema.optionalKey<Schema.$Array<Schema.String>>;
        /** Attributes and methods as written (`+String name`, `+deposit(amount) bool`); one with `(` is a method. */
        members: Schema.optionalKey<Schema.$Array<Schema.String>>;
        /** A lollipop is the open circle an interface is drawn as, its label beside it. */
        kind: Schema.optionalKey<Schema.Literals<readonly ["lollipop"]>>;
        namespace: Schema.optionalKey<Schema.String>;
        class: Schema.optionalKey<Schema.String>;
        link: Schema.optionalKey<Schema.String>;
    }>>;
    relations: Schema.$Array<Schema.Struct<{
        /** The end at `to`; absent is none. */
        head: Schema.optionalKey<Schema.Literals<readonly ["none", "arrow", "triangle", "diamond", "filled-diamond"]>>;
        /** The end at `from`; absent is none. */
        tail: Schema.optionalKey<Schema.Literals<readonly ["none", "arrow", "triangle", "diamond", "filled-diamond"]>>;
        /** Dashed for a dependency or a realization; absent is solid. */
        line: Schema.optionalKey<Schema.Literals<readonly ["solid", "dashed"]>>;
        label: Schema.optionalKey<Schema.String>;
        /** Counts beside the ends: `1`, `0..*`, `many`. */
        fromLabel: Schema.optionalKey<Schema.String>;
        toLabel: Schema.optionalKey<Schema.String>;
        from: Schema.String;
        to: Schema.String;
    }>>;
    namespaces: Schema.optionalKey<Schema.$Array<Schema.Struct<{
        id: Schema.String;
        label: Schema.optionalKey<Schema.String>;
        parent: Schema.optionalKey<Schema.String>;
    }>>>;
    notes: Schema.optionalKey<Schema.$Array<Schema.Struct<{
        id: Schema.String;
        text: Schema.String;
        for: Schema.optionalKey<Schema.String>;
    }>>>;
}>;
export interface ClassDiagram extends M.Of<typeof _Model> {
}
export declare const Model: Schema.Codec<ClassDiagram, unknown>;
export {};
