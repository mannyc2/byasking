/**
 * State diagram, part 1 of 4: the model Schema. States, which nest by `parent` (a state that others name is a
 * composite, and a region one of its concurrent parts), the transitions between them, and notes. Start and end
 * points, choices, forks and joins are states of their kind. Flowchart's shape: parts annotated, layout and look in
 * the model; Mermaid's `classDef` and `style` lines are look rules, `direction` is `layout.direction` (a composite's,
 * a `Group` rule).
 *
 * @since 1.0.0
 */
import * as M from "@effect-diagram/core/kit/Model";
import * as Schema from "effect/Schema";
/** What a state is besides a plain one: a start or end point, a choice, a fork or join bar, a concurrent region. */
export declare const Kind: Schema.Literals<readonly ["start", "end", "choice", "fork", "join", "region"]>;
export declare const State: Schema.Struct<{
    /** Lines under the name: each later `w : ...`. */
    details: Schema.optionalKey<Schema.$Array<Schema.String>>;
    kind: Schema.optionalKey<Schema.Literals<readonly ["start", "end", "choice", "fork", "join", "region"]>>;
    class: Schema.optionalKey<Schema.String>;
    link: Schema.optionalKey<Schema.String>;
    id: Schema.String;
    label: Schema.optionalKey<Schema.String>;
    parent: Schema.optionalKey<Schema.String>;
}>;
export declare const Transition: Schema.Struct<{
    label: Schema.optionalKey<Schema.String>;
    from: Schema.String;
    to: Schema.String;
}>;
export declare const Note: Schema.Struct<{
    side: Schema.optionalKey<Schema.Literals<readonly ["left", "right"]>>;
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
    states: Schema.$Array<Schema.Struct<{
        /** Lines under the name: each later `w : ...`. */
        details: Schema.optionalKey<Schema.$Array<Schema.String>>;
        kind: Schema.optionalKey<Schema.Literals<readonly ["start", "end", "choice", "fork", "join", "region"]>>;
        class: Schema.optionalKey<Schema.String>;
        link: Schema.optionalKey<Schema.String>;
        id: Schema.String;
        label: Schema.optionalKey<Schema.String>;
        parent: Schema.optionalKey<Schema.String>;
    }>>;
    transitions: Schema.$Array<Schema.Struct<{
        label: Schema.optionalKey<Schema.String>;
        from: Schema.String;
        to: Schema.String;
    }>>;
    notes: Schema.optionalKey<Schema.$Array<Schema.Struct<{
        side: Schema.optionalKey<Schema.Literals<readonly ["left", "right"]>>;
        id: Schema.String;
        text: Schema.String;
        for: Schema.optionalKey<Schema.String>;
    }>>>;
}>;
export interface StateDiagram extends M.Of<typeof _Model> {
}
export declare const Model: Schema.Codec<StateDiagram, unknown>;
export {};
