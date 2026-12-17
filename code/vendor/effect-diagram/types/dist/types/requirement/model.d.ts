/**
 * Requirement diagram, part 1 of 4: the model Schema. Requirements with the number they go by, their text, their
 * risk and how they are verified; elements that satisfy, verify or trace them; and the relations between the two.
 * Flowchart's shape: parts annotated, layout and look in the model; Mermaid's `classDef` and `style` lines are look
 * rules, `direction` is `layout.direction`.
 *
 * @since 1.0.0
 */
import * as M from "@effect-diagram/core/kit/Model";
import * as Schema from "effect/Schema";
/** What a requirement is: a plain one, functional, interface, performance, physical, or a design constraint. */
export declare const Kind: Schema.Literals<readonly ["requirement", "functional", "interface", "performance", "physical", "design-constraint"]>;
/** What a relation says its `from` does to its `to`. */
export declare const RelationType: Schema.Literals<readonly ["contains", "copies", "derives", "satisfies", "verifies", "refines", "traces"]>;
export declare const Requirement: Schema.Struct<{
    id: Schema.String;
    /** The name drawn, when not the id: a quoted name an id cannot hold. */
    label: Schema.optionalKey<Schema.String>;
    /** Absent is a plain requirement. */
    kind: Schema.optionalKey<Schema.Literals<readonly ["requirement", "functional", "interface", "performance", "physical", "design-constraint"]>>;
    /** The number it goes by, `1.2.1` (Mermaid's `id:`). */
    number: Schema.optionalKey<Schema.String>;
    text: Schema.optionalKey<Schema.String>;
    risk: Schema.optionalKey<Schema.Literals<readonly ["low", "medium", "high"]>>;
    /** How it is shown to be met (Mermaid's `verifymethod:`). */
    verification: Schema.optionalKey<Schema.Literals<readonly ["analysis", "demonstration", "inspection", "test"]>>;
    class: Schema.optionalKey<Schema.String>;
}>;
export declare const Element: Schema.Struct<{
    id: Schema.String;
    label: Schema.optionalKey<Schema.String>;
    /** What it is: `simulation`, `service`, `test suite` (Mermaid's `type:`). */
    type: Schema.optionalKey<Schema.String>;
    /** Where its document is (Mermaid's `docref:`). */
    reference: Schema.optionalKey<Schema.String>;
    class: Schema.optionalKey<Schema.String>;
}>;
export declare const Relation: Schema.Struct<{
    type: Schema.Literals<readonly ["contains", "copies", "derives", "satisfies", "verifies", "refines", "traces"]>;
    from: Schema.String;
    to: Schema.String;
}>;
declare const _Model: Schema.Struct<{
    readonly title: Schema.optionalKey<Schema.String>;
    readonly description: Schema.optionalKey<Schema.String>;
    readonly look: Schema.optionalKey<Schema.Codec<import("@effect-diagram/scene/Look").Override, unknown, never, never>>;
    readonly layout: Schema.optionalKey<Schema.Codec<import("@effect-diagram/layout/Layout").Settings, import("@effect-diagram/layout/Layout").Settings, never, never>>;
} & {
    requirements: Schema.$Array<Schema.Struct<{
        id: Schema.String;
        /** The name drawn, when not the id: a quoted name an id cannot hold. */
        label: Schema.optionalKey<Schema.String>;
        /** Absent is a plain requirement. */
        kind: Schema.optionalKey<Schema.Literals<readonly ["requirement", "functional", "interface", "performance", "physical", "design-constraint"]>>;
        /** The number it goes by, `1.2.1` (Mermaid's `id:`). */
        number: Schema.optionalKey<Schema.String>;
        text: Schema.optionalKey<Schema.String>;
        risk: Schema.optionalKey<Schema.Literals<readonly ["low", "medium", "high"]>>;
        /** How it is shown to be met (Mermaid's `verifymethod:`). */
        verification: Schema.optionalKey<Schema.Literals<readonly ["analysis", "demonstration", "inspection", "test"]>>;
        class: Schema.optionalKey<Schema.String>;
    }>>;
    elements: Schema.optionalKey<Schema.$Array<Schema.Struct<{
        id: Schema.String;
        label: Schema.optionalKey<Schema.String>;
        /** What it is: `simulation`, `service`, `test suite` (Mermaid's `type:`). */
        type: Schema.optionalKey<Schema.String>;
        /** Where its document is (Mermaid's `docref:`). */
        reference: Schema.optionalKey<Schema.String>;
        class: Schema.optionalKey<Schema.String>;
    }>>>;
    relations: Schema.$Array<Schema.Struct<{
        type: Schema.Literals<readonly ["contains", "copies", "derives", "satisfies", "verifies", "refines", "traces"]>;
        from: Schema.String;
        to: Schema.String;
    }>>;
}>;
export interface RequirementDiagram extends M.Of<typeof _Model> {
}
export declare const Model: Schema.Codec<RequirementDiagram, unknown>;
export {};
