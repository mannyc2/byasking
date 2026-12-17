/**
 * Sequence, part 1 of 4: the model Schema. Who takes part, and what passes between them, in order.
 *
 * - `participants`, in column order: a label, a kind (a box, a person, a database, ...), the box they stand in.
 * - `boxes`: participants grouped under a label and a colour.
 * - `steps`, one flat list in time order: messages, notes, activations, numbering, blocks (`loop`, `alt`, `opt`,
 *   `par`, `critical`, `break`, `rect`) and branches (`else`, `and`, `option`). A step inside a block names it in
 *   `in`; a block holds the steps right after it that name it, and a branch splits it into parts. Flat, so the
 *   catalog's generic checks, renames, id-pointers and the graph view work on steps as on any parts.
 *
 * Mermaid's `rightAngles` is `layout.routes: "orthogonal"` (a message to itself turns square); the rest of its
 * config is `options`. Feet (participants again at the foot) are off unless `options.mirror` is true.
 *
 * @since 1.0.0
 */
import * as M from "@effect-diagram/core/kit/Model";
import * as Schema from "effect/Schema";
import { blockKinds } from "./kinds.js";
export declare const kinds: readonly ["participant", "actor", "boundary", "control", "entity", "database", "collections", "queue"];
export { blockKinds };
export declare const Participant: Schema.Struct<{
    id: Schema.String;
    label: Schema.optionalKey<Schema.String>;
    /** A plain participant when left out. */
    kind: Schema.optionalKey<Schema.Literals<readonly ["participant", "actor", "boundary", "control", "entity", "database", "collections", "queue"]>>;
    box: Schema.optionalKey<Schema.String>;
    /** Named addresses (a dashboard, a runbook): kept and described, never drawn. */
    links: Schema.optionalKey<Schema.$Record<Schema.String, Schema.String>>;
    properties: Schema.optionalKey<Schema.$Record<Schema.String, Schema.String>>;
    wrap: Schema.optionalKey<Schema.Boolean>;
}>;
export declare const Box: Schema.Struct<{
    id: Schema.String;
    label: Schema.optionalKey<Schema.String>;
    color: Schema.optionalKey<Schema.String>;
    wrap: Schema.optionalKey<Schema.Boolean>;
}>;
export declare const Message: Schema.Struct<{
    text: Schema.optionalKey<Schema.String>;
    /** Solid when left out; dotted is a reply. */
    line: Schema.optionalKey<Schema.Literals<readonly ["solid", "dotted"]>>;
    /** An arrow when left out; cross is a lost message, async an open head, half and stick half a head. */
    head: Schema.optionalKey<Schema.Literals<readonly ["arrow", "none", "cross", "async", "half", "stick"]>>;
    /** Which half a half or stick head draws, seen along the line. */
    side: Schema.optionalKey<Schema.Literals<readonly ["top", "bottom"]>>;
    /** Where the head is: the receiver when left out. */
    ends: Schema.optionalKey<Schema.Literals<readonly ["receiver", "sender", "both"]>>;
    /** Starts an activation of the receiver (`+`). */
    activate: Schema.optionalKey<Schema.Boolean>;
    /** Ends an activation of the sender (`-`). */
    deactivate: Schema.optionalKey<Schema.Boolean>;
    /** A circle where the line meets the outside (`()`). */
    connect: Schema.optionalKey<Schema.Literals<readonly ["sender", "receiver", "both"]>>;
    /** Brings the receiver into being: its column starts here. */
    create: Schema.optionalKey<Schema.Boolean>;
    /** Ends the life of the sender, the receiver or both: a cross, and the lifeline stops. */
    destroy: Schema.optionalKey<Schema.Literals<readonly ["sender", "receiver", "both"]>>;
    wrap: Schema.optionalKey<Schema.Boolean>;
    in: Schema.optionalKey<Schema.String>;
    from: Schema.String;
    to: Schema.String;
    type: Schema.Literal<"message">;
    id: Schema.optionalKey<Schema.String>;
}>;
export declare const Note: Schema.Struct<{
    type: Schema.Literal<"note">;
    id: Schema.optionalKey<Schema.String>;
    side: Schema.Literals<readonly ["left", "right", "over"]>;
    at: Schema.String;
    /** A second participant, for a note over both. */
    and: Schema.optionalKey<Schema.String>;
    text: Schema.String;
    wrap: Schema.optionalKey<Schema.Boolean>;
    in: Schema.optionalKey<Schema.String>;
}>;
export declare const Block: Schema.Struct<{
    type: Schema.Literals<readonly ["loop", "alt", "opt", "par", "critical", "break", "rect"]>;
    id: Schema.String;
    /** The condition or name, after the kind. */
    label: Schema.optionalKey<Schema.String>;
    /** A rect's colour. */
    color: Schema.optionalKey<Schema.String>;
    /** A par whose parts run over each other (`par_over`). */
    over: Schema.optionalKey<Schema.Boolean>;
    in: Schema.optionalKey<Schema.String>;
}>;
export declare const Branch: Schema.Struct<{
    type: Schema.Literals<readonly ["else", "and", "option"]>;
    id: Schema.optionalKey<Schema.String>;
    label: Schema.optionalKey<Schema.String>;
    in: Schema.String;
}>;
export declare const Activation: Schema.Struct<{
    type: Schema.Literals<readonly ["activate", "deactivate"]>;
    participant: Schema.String;
    in: Schema.optionalKey<Schema.String>;
}>;
export declare const Numbering: Schema.Struct<{
    type: Schema.Literal<"autonumber">;
    start: Schema.optionalKey<Schema.Finite>;
    step: Schema.optionalKey<Schema.Finite>;
    off: Schema.optionalKey<Schema.Boolean>;
    in: Schema.optionalKey<Schema.String>;
}>;
export declare const Step: Schema.Union<readonly [Schema.Struct<{
    text: Schema.optionalKey<Schema.String>;
    /** Solid when left out; dotted is a reply. */
    line: Schema.optionalKey<Schema.Literals<readonly ["solid", "dotted"]>>;
    /** An arrow when left out; cross is a lost message, async an open head, half and stick half a head. */
    head: Schema.optionalKey<Schema.Literals<readonly ["arrow", "none", "cross", "async", "half", "stick"]>>;
    /** Which half a half or stick head draws, seen along the line. */
    side: Schema.optionalKey<Schema.Literals<readonly ["top", "bottom"]>>;
    /** Where the head is: the receiver when left out. */
    ends: Schema.optionalKey<Schema.Literals<readonly ["receiver", "sender", "both"]>>;
    /** Starts an activation of the receiver (`+`). */
    activate: Schema.optionalKey<Schema.Boolean>;
    /** Ends an activation of the sender (`-`). */
    deactivate: Schema.optionalKey<Schema.Boolean>;
    /** A circle where the line meets the outside (`()`). */
    connect: Schema.optionalKey<Schema.Literals<readonly ["sender", "receiver", "both"]>>;
    /** Brings the receiver into being: its column starts here. */
    create: Schema.optionalKey<Schema.Boolean>;
    /** Ends the life of the sender, the receiver or both: a cross, and the lifeline stops. */
    destroy: Schema.optionalKey<Schema.Literals<readonly ["sender", "receiver", "both"]>>;
    wrap: Schema.optionalKey<Schema.Boolean>;
    in: Schema.optionalKey<Schema.String>;
    from: Schema.String;
    to: Schema.String;
    type: Schema.Literal<"message">;
    id: Schema.optionalKey<Schema.String>;
}>, Schema.Struct<{
    type: Schema.Literal<"note">;
    id: Schema.optionalKey<Schema.String>;
    side: Schema.Literals<readonly ["left", "right", "over"]>;
    at: Schema.String;
    /** A second participant, for a note over both. */
    and: Schema.optionalKey<Schema.String>;
    text: Schema.String;
    wrap: Schema.optionalKey<Schema.Boolean>;
    in: Schema.optionalKey<Schema.String>;
}>, Schema.Struct<{
    type: Schema.Literals<readonly ["loop", "alt", "opt", "par", "critical", "break", "rect"]>;
    id: Schema.String;
    /** The condition or name, after the kind. */
    label: Schema.optionalKey<Schema.String>;
    /** A rect's colour. */
    color: Schema.optionalKey<Schema.String>;
    /** A par whose parts run over each other (`par_over`). */
    over: Schema.optionalKey<Schema.Boolean>;
    in: Schema.optionalKey<Schema.String>;
}>, Schema.Struct<{
    type: Schema.Literals<readonly ["else", "and", "option"]>;
    id: Schema.optionalKey<Schema.String>;
    label: Schema.optionalKey<Schema.String>;
    in: Schema.String;
}>, Schema.Struct<{
    type: Schema.Literals<readonly ["activate", "deactivate"]>;
    participant: Schema.String;
    in: Schema.optionalKey<Schema.String>;
}>, Schema.Struct<{
    type: Schema.Literal<"autonumber">;
    start: Schema.optionalKey<Schema.Finite>;
    step: Schema.optionalKey<Schema.Finite>;
    off: Schema.optionalKey<Schema.Boolean>;
    in: Schema.optionalKey<Schema.String>;
}>]>;
export declare const Options: Schema.Struct<{
    /** Participants again at the foot of the lifelines. */
    mirror: Schema.optionalKey<Schema.Boolean>;
    /** Where a message's words sit along it: left when left out (r11). */
    align: Schema.optionalKey<Schema.Literals<readonly ["left", "center", "right"]>>;
    /** Number every message, as if the steps began with autonumber. */
    numbered: Schema.optionalKey<Schema.Boolean>;
    /** Leave out participants no step names. */
    hideUnused: Schema.optionalKey<Schema.Boolean>;
}>;
declare const _Model: Schema.Struct<{
    readonly title: Schema.optionalKey<Schema.String>;
    readonly description: Schema.optionalKey<Schema.String>;
    readonly look: Schema.optionalKey<Schema.Codec<import("@effect-diagram/scene/Look").Override, unknown, never, never>>;
    readonly layout: Schema.optionalKey<Schema.Codec<import("@effect-diagram/layout/Layout").Settings, import("@effect-diagram/layout/Layout").Settings, never, never>>;
} & {
    participants: Schema.$Array<Schema.Struct<{
        id: Schema.String;
        label: Schema.optionalKey<Schema.String>;
        /** A plain participant when left out. */
        kind: Schema.optionalKey<Schema.Literals<readonly ["participant", "actor", "boundary", "control", "entity", "database", "collections", "queue"]>>;
        box: Schema.optionalKey<Schema.String>;
        /** Named addresses (a dashboard, a runbook): kept and described, never drawn. */
        links: Schema.optionalKey<Schema.$Record<Schema.String, Schema.String>>;
        properties: Schema.optionalKey<Schema.$Record<Schema.String, Schema.String>>;
        wrap: Schema.optionalKey<Schema.Boolean>;
    }>>;
    boxes: Schema.optionalKey<Schema.$Array<Schema.Struct<{
        id: Schema.String;
        label: Schema.optionalKey<Schema.String>;
        color: Schema.optionalKey<Schema.String>;
        wrap: Schema.optionalKey<Schema.Boolean>;
    }>>>;
    steps: Schema.$Array<Schema.Union<readonly [Schema.Struct<{
        text: Schema.optionalKey<Schema.String>;
        /** Solid when left out; dotted is a reply. */
        line: Schema.optionalKey<Schema.Literals<readonly ["solid", "dotted"]>>;
        /** An arrow when left out; cross is a lost message, async an open head, half and stick half a head. */
        head: Schema.optionalKey<Schema.Literals<readonly ["arrow", "none", "cross", "async", "half", "stick"]>>;
        /** Which half a half or stick head draws, seen along the line. */
        side: Schema.optionalKey<Schema.Literals<readonly ["top", "bottom"]>>;
        /** Where the head is: the receiver when left out. */
        ends: Schema.optionalKey<Schema.Literals<readonly ["receiver", "sender", "both"]>>;
        /** Starts an activation of the receiver (`+`). */
        activate: Schema.optionalKey<Schema.Boolean>;
        /** Ends an activation of the sender (`-`). */
        deactivate: Schema.optionalKey<Schema.Boolean>;
        /** A circle where the line meets the outside (`()`). */
        connect: Schema.optionalKey<Schema.Literals<readonly ["sender", "receiver", "both"]>>;
        /** Brings the receiver into being: its column starts here. */
        create: Schema.optionalKey<Schema.Boolean>;
        /** Ends the life of the sender, the receiver or both: a cross, and the lifeline stops. */
        destroy: Schema.optionalKey<Schema.Literals<readonly ["sender", "receiver", "both"]>>;
        wrap: Schema.optionalKey<Schema.Boolean>;
        in: Schema.optionalKey<Schema.String>;
        from: Schema.String;
        to: Schema.String;
        type: Schema.Literal<"message">;
        id: Schema.optionalKey<Schema.String>;
    }>, Schema.Struct<{
        type: Schema.Literal<"note">;
        id: Schema.optionalKey<Schema.String>;
        side: Schema.Literals<readonly ["left", "right", "over"]>;
        at: Schema.String;
        /** A second participant, for a note over both. */
        and: Schema.optionalKey<Schema.String>;
        text: Schema.String;
        wrap: Schema.optionalKey<Schema.Boolean>;
        in: Schema.optionalKey<Schema.String>;
    }>, Schema.Struct<{
        type: Schema.Literals<readonly ["loop", "alt", "opt", "par", "critical", "break", "rect"]>;
        id: Schema.String;
        /** The condition or name, after the kind. */
        label: Schema.optionalKey<Schema.String>;
        /** A rect's colour. */
        color: Schema.optionalKey<Schema.String>;
        /** A par whose parts run over each other (`par_over`). */
        over: Schema.optionalKey<Schema.Boolean>;
        in: Schema.optionalKey<Schema.String>;
    }>, Schema.Struct<{
        type: Schema.Literals<readonly ["else", "and", "option"]>;
        id: Schema.optionalKey<Schema.String>;
        label: Schema.optionalKey<Schema.String>;
        in: Schema.String;
    }>, Schema.Struct<{
        type: Schema.Literals<readonly ["activate", "deactivate"]>;
        participant: Schema.String;
        in: Schema.optionalKey<Schema.String>;
    }>, Schema.Struct<{
        type: Schema.Literal<"autonumber">;
        start: Schema.optionalKey<Schema.Finite>;
        step: Schema.optionalKey<Schema.Finite>;
        off: Schema.optionalKey<Schema.Boolean>;
        in: Schema.optionalKey<Schema.String>;
    }>]>>;
    options: Schema.optionalKey<Schema.Struct<{
        /** Participants again at the foot of the lifelines. */
        mirror: Schema.optionalKey<Schema.Boolean>;
        /** Where a message's words sit along it: left when left out (r11). */
        align: Schema.optionalKey<Schema.Literals<readonly ["left", "center", "right"]>>;
        /** Number every message, as if the steps began with autonumber. */
        numbered: Schema.optionalKey<Schema.Boolean>;
        /** Leave out participants no step names. */
        hideUnused: Schema.optionalKey<Schema.Boolean>;
    }>>;
}>;
export interface Sequence extends M.Of<typeof _Model> {
}
export type Step = Sequence["steps"][number];
export declare const Model: Schema.Codec<Sequence, unknown>;
