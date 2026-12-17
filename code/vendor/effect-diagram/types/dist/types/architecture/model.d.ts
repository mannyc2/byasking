/**
 * Architecture diagram, part 1 of 4: the model Schema. Services (an icon over a title), junctions where edges meet,
 * and groups that hold them, joined by edges that leave and enter by a side: `left`, `right`, `top` or `bottom`. The
 * sides place the parts: an edge from a's right to b's left puts b right of a. Flowchart's shape: parts annotated,
 * layout and look in the model; Mermaid's `align row` and `align column` lines are `Align` layout rules, and a name
 * in one that is no part is a `dangling-ref`, as any reference to a missing part is.
 *
 * @since 1.0.0
 */
import * as M from "@effect-diagram/core/kit/Model";
import * as Schema from "effect/Schema";
/** The side of a part an edge leaves or enters by. */
export declare const Side: Schema.Literals<readonly ["left", "right", "top", "bottom"]>;
export declare const Service: Schema.Struct<{
    id: Schema.String;
    /** The title drawn under the icon; absent, none. */
    label: Schema.optionalKey<Schema.String>;
    /** The icon: `database`, `server`, `disk`, `internet` or `cloud`, or a pack's (`logos:aws-s3`) the look has. */
    icon: Schema.optionalKey<Schema.String>;
    /** Words drawn in the service's box in place of an icon. */
    text: Schema.optionalKey<Schema.String>;
    group: Schema.optionalKey<Schema.String>;
}>;
export declare const Junction: Schema.Struct<{
    id: Schema.String;
    group: Schema.optionalKey<Schema.String>;
}>;
export declare const Group: Schema.Struct<{
    /** An icon drawn before the title, as a service's. */
    icon: Schema.optionalKey<Schema.String>;
    id: Schema.String;
    label: Schema.optionalKey<Schema.String>;
    parent: Schema.optionalKey<Schema.String>;
}>;
export declare const Edge: Schema.Struct<{
    /** The side of `from` the edge leaves by. */
    fromSide: Schema.Literals<readonly ["left", "right", "top", "bottom"]>;
    toSide: Schema.Literals<readonly ["left", "right", "top", "bottom"]>;
    label: Schema.optionalKey<Schema.String>;
    /** The ends drawn with an arrowhead; absent, neither. */
    arrow: Schema.optionalKey<Schema.Literals<readonly ["to", "from", "both"]>>;
    /** The edge meets the border of the group round `from` (or `to`), not the part (Mermaid's `{group}`). */
    fromGroup: Schema.optionalKey<Schema.Boolean>;
    toGroup: Schema.optionalKey<Schema.Boolean>;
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
    services: Schema.$Array<Schema.Struct<{
        id: Schema.String;
        /** The title drawn under the icon; absent, none. */
        label: Schema.optionalKey<Schema.String>;
        /** The icon: `database`, `server`, `disk`, `internet` or `cloud`, or a pack's (`logos:aws-s3`) the look has. */
        icon: Schema.optionalKey<Schema.String>;
        /** Words drawn in the service's box in place of an icon. */
        text: Schema.optionalKey<Schema.String>;
        group: Schema.optionalKey<Schema.String>;
    }>>;
    junctions: Schema.optionalKey<Schema.$Array<Schema.Struct<{
        id: Schema.String;
        group: Schema.optionalKey<Schema.String>;
    }>>>;
    groups: Schema.optionalKey<Schema.$Array<Schema.Struct<{
        /** An icon drawn before the title, as a service's. */
        icon: Schema.optionalKey<Schema.String>;
        id: Schema.String;
        label: Schema.optionalKey<Schema.String>;
        parent: Schema.optionalKey<Schema.String>;
    }>>>;
    edges: Schema.$Array<Schema.Struct<{
        /** The side of `from` the edge leaves by. */
        fromSide: Schema.Literals<readonly ["left", "right", "top", "bottom"]>;
        toSide: Schema.Literals<readonly ["left", "right", "top", "bottom"]>;
        label: Schema.optionalKey<Schema.String>;
        /** The ends drawn with an arrowhead; absent, neither. */
        arrow: Schema.optionalKey<Schema.Literals<readonly ["to", "from", "both"]>>;
        /** The edge meets the border of the group round `from` (or `to`), not the part (Mermaid's `{group}`). */
        fromGroup: Schema.optionalKey<Schema.Boolean>;
        toGroup: Schema.optionalKey<Schema.Boolean>;
        from: Schema.String;
        to: Schema.String;
        /** Optional: an edge without an id is keyed `from->to` (`#2` for repeats). */
        id: Schema.optionalKey<Schema.String>;
    }>>;
}>;
export interface ArchitectureDiagram extends M.Of<typeof _Model> {
}
export declare const Model: Schema.Codec<ArchitectureDiagram, unknown>;
export {};
