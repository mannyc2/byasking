/** The board's view's messages, and the Schemas of what they and its Commands carry. */
import * as Schema from "effect/Schema";
import { UiSchema } from "effect/ui";
/** The keys the board takes on its box: the walk, the pick and the drop, and the camera's (`+ = - 0`). */
export declare const Keys: readonly ["Space", "Enter", "Escape", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End", "+", "=", "-", "0"];
export declare const Scheme: Schema.Literals<readonly ["light", "dark", "attribute", "auto"]>;
/**
 * A pointer's sample for the board: its phase, its point, its pointer and its place in the view's order; its event's
 * time, and a move's merged points.
 */
export declare const POINTER: {
    phase: Schema.Literals<readonly ["Down", "Move", "Up", "Cancel"]>;
    x: Schema.Finite;
    y: Schema.Finite;
    pointer: Schema.Finite;
    seq: Schema.Finite;
    t: Schema.optional<Schema.Finite>;
    coalesced: Schema.optional<Schema.$Array<Schema.Struct<{
        readonly x: Schema.Finite;
        readonly y: Schema.Finite;
        readonly t: Schema.Finite;
    }>>>;
};
export declare const KEY_ARGS: {
    key: Schema.Literals<readonly ["Space", "Enter", "Escape", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End", "+", "=", "-", "0"]>;
    shift: Schema.Boolean;
};
export declare const RESIZE_ARGS: {
    width: Schema.Finite;
    sizes: Schema.$Record<Schema.String, Schema.Struct<{
        readonly width: Schema.optionalKey<Schema.Finite>;
        readonly height: Schema.optionalKey<Schema.Finite>;
    }>>;
};
/**
 * A wheel the board takes: `deltaX` and `deltaY` px at a point of the view, with Control held or not (`ctrl`), and
 * Command (`meta`) apart from it.
 */
export declare const WHEEL_ARGS: {
    x: Schema.Finite;
    y: Schema.Finite;
    deltaX: Schema.Finite;
    deltaY: Schema.Finite;
    ctrl: Schema.Boolean;
    meta: Schema.Boolean;
};
/** Two fingers spread `scale` times about a point of the view. */
export declare const PINCH_ARGS: {
    x: Schema.Finite;
    y: Schema.Finite;
    scale: Schema.Finite;
};
/** Control or Command with a key, for the plugin that takes it. */
export declare const CHORD_ARGS: {
    key: Schema.String;
};
/** A chord run by the plugin that takes it, with the scheme the board is drawn in. */
export declare const CHORD_RUN: {
    key: Schema.String;
    scheme: Schema.optional<Schema.Literals<readonly ["light", "dark", "attribute", "auto"]>>;
};
/**
 * The board's view's messages. Points are in the view's px (the drawing's viewBox), which the board reads through its
 * camera. The view reads the board as it is now (`$.reads.board`), and hears what it says (`Said`).
 */
export declare const BoardViewMessage: UiSchema.TaggedEnum<{
    readonly PressedPointer: Schema.TaggedStruct<"PressedPointer", {
        x: Schema.Finite;
        y: Schema.Finite;
        pointer: Schema.Finite;
        t: Schema.optional<Schema.Finite>;
    }>;
    readonly MovedPointer: Schema.TaggedStruct<"MovedPointer", {
        x: Schema.Finite;
        y: Schema.Finite;
        pointer: Schema.Finite;
        t: Schema.optional<Schema.Finite>;
        coalesced: Schema.optional<Schema.$Array<Schema.Struct<{
            readonly x: Schema.Finite;
            readonly y: Schema.Finite;
            readonly t: Schema.Finite;
        }>>>;
    }>;
    readonly ReleasedPointer: Schema.TaggedStruct<"ReleasedPointer", {
        x: Schema.Finite;
        y: Schema.Finite;
        pointer: Schema.Finite;
        t: Schema.optional<Schema.Finite>;
    }>;
    readonly CancelledPointer: Schema.TaggedStruct<"CancelledPointer", {
        x: Schema.Finite;
        y: Schema.Finite;
        pointer: Schema.Finite;
        t: Schema.optional<Schema.Finite>;
    }>;
    readonly PressedKey: Schema.TaggedStruct<"PressedKey", {
        key: Schema.Literals<readonly ["Space", "Enter", "Escape", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End", "+", "=", "-", "0"]>;
        shift: Schema.Boolean;
    }>;
    readonly PressedChord: Schema.TaggedStruct<"PressedChord", {
        key: Schema.String;
    }>;
    readonly Wheeled: Schema.TaggedStruct<"Wheeled", {
        x: Schema.Finite;
        y: Schema.Finite;
        deltaX: Schema.Finite;
        deltaY: Schema.Finite;
        ctrl: Schema.Boolean;
        meta: Schema.Boolean;
    }>;
    readonly Pinched: Schema.TaggedStruct<"Pinched", {
        x: Schema.Finite;
        y: Schema.Finite;
        scale: Schema.Finite;
    }>;
    readonly FocusedBoard: Schema.TaggedStruct<"FocusedBoard", {}>;
    readonly MeasuredBoard: Schema.TaggedStruct<"MeasuredBoard", {
        width: Schema.Finite;
        sizes: Schema.$Record<Schema.String, Schema.Struct<{
            readonly width: Schema.optionalKey<Schema.Finite>;
            readonly height: Schema.optionalKey<Schema.Finite>;
        }>>;
    }>;
    readonly Said: Schema.TaggedStruct<"Said", {
        readonly words: Schema.String;
    }>;
}>;
export type BoardViewMessage = typeof BoardViewMessage.Type;
