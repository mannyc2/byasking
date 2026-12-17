/**
 * Agent flow, part 1 of 4: the model Schema. The work of agents: steps (a task, a tool call, an input, a decision, a
 * reference document, an action, a connector to an outside service) in flows, one an agent, which nest; lines say
 * what follows what, what reads what, and what fails to what. A flow may be collapsed (drawn as one box) or shared
 * (Mermaid's `global`: what every flow may read).
 *
 * @since 1.0.0
 */
import * as M from "@effect-diagram/core/kit/Model";
import * as Schema from "effect/Schema";
/** A step's kind; absent is a task. */
export declare const Kind: Schema.Literals<readonly ["task", "tool", "input", "decision", "refdoc", "action", "connector"]>;
export declare const Step: Schema.Struct<{
    id: Schema.String;
    label: Schema.optionalKey<Schema.String>;
    kind: Schema.optionalKey<Schema.Literals<readonly ["task", "tool", "input", "decision", "refdoc", "action", "connector"]>>;
    flow: Schema.optionalKey<Schema.String>;
    /** The other keys of Mermaid's `@{ ... }`, as written: a tool's `params` and `returns`, a flow's `instruction`. */
    meta: Schema.optionalKey<Schema.$Record<Schema.String, Schema.String>>;
    class: Schema.optionalKey<Schema.String>;
}>;
export declare const Flow: Schema.Struct<{
    /** Mermaid's `global`: what every flow may read. */
    shared: Schema.optionalKey<Schema.Boolean>;
    /** Drawn as one box that says how many steps it holds. */
    collapsed: Schema.optionalKey<Schema.Boolean>;
    meta: Schema.optionalKey<Schema.$Record<Schema.String, Schema.String>>;
    class: Schema.optionalKey<Schema.String>;
    id: Schema.String;
    label: Schema.optionalKey<Schema.String>;
    parent: Schema.optionalKey<Schema.String>;
}>;
export declare const Line: Schema.Struct<{
    /** What follows (absent), what reads, or what fails to. */
    kind: Schema.optionalKey<Schema.Literals<readonly ["sequence", "reference", "failure"]>>;
    label: Schema.optionalKey<Schema.String>;
    class: Schema.optionalKey<Schema.String>;
    from: Schema.String;
    to: Schema.String;
    /** Optional: a line without an id is keyed `from->to` (`#2` for repeats). */
    id: Schema.optionalKey<Schema.String>;
}>;
declare const _Model: Schema.Struct<{
    readonly title: Schema.optionalKey<Schema.String>;
    readonly description: Schema.optionalKey<Schema.String>;
    readonly look: Schema.optionalKey<Schema.Codec<import("@effect-diagram/scene/Look").Override, unknown, never, never>>;
    readonly layout: Schema.optionalKey<Schema.Codec<import("@effect-diagram/layout/Layout").Settings, import("@effect-diagram/layout/Layout").Settings, never, never>>;
} & {
    steps: Schema.$Array<Schema.Struct<{
        id: Schema.String;
        label: Schema.optionalKey<Schema.String>;
        kind: Schema.optionalKey<Schema.Literals<readonly ["task", "tool", "input", "decision", "refdoc", "action", "connector"]>>;
        flow: Schema.optionalKey<Schema.String>;
        /** The other keys of Mermaid's `@{ ... }`, as written: a tool's `params` and `returns`, a flow's `instruction`. */
        meta: Schema.optionalKey<Schema.$Record<Schema.String, Schema.String>>;
        class: Schema.optionalKey<Schema.String>;
    }>>;
    flows: Schema.optionalKey<Schema.$Array<Schema.Struct<{
        /** Mermaid's `global`: what every flow may read. */
        shared: Schema.optionalKey<Schema.Boolean>;
        /** Drawn as one box that says how many steps it holds. */
        collapsed: Schema.optionalKey<Schema.Boolean>;
        meta: Schema.optionalKey<Schema.$Record<Schema.String, Schema.String>>;
        class: Schema.optionalKey<Schema.String>;
        id: Schema.String;
        label: Schema.optionalKey<Schema.String>;
        parent: Schema.optionalKey<Schema.String>;
    }>>>;
    lines: Schema.$Array<Schema.Struct<{
        /** What follows (absent), what reads, or what fails to. */
        kind: Schema.optionalKey<Schema.Literals<readonly ["sequence", "reference", "failure"]>>;
        label: Schema.optionalKey<Schema.String>;
        class: Schema.optionalKey<Schema.String>;
        from: Schema.String;
        to: Schema.String;
        /** Optional: a line without an id is keyed `from->to` (`#2` for repeats). */
        id: Schema.optionalKey<Schema.String>;
    }>>;
}>;
export interface AgentFlow extends M.Of<typeof _Model> {
}
export declare const Model: Schema.Codec<AgentFlow, unknown>;
export {};
