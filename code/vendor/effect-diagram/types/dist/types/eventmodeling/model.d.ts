/**
 * Event modeling, the model Schema: frames in time order, each an entity of one of five kinds, fed by the frames it
 * names (or, naming none, by the last frame before it in another lane), showing a data block or data of its own, with
 * notes and given/when/then specifications on frames. A frame is keyed by its number as written (`01`).
 *
 * @since 1.0.0
 */
import * as M from "@effect-diagram/core/kit/Model";
import * as Schema from "effect/Schema";
/** ui (a screen), processor (an automation), command, readmodel or event. */
export declare const Kind: Schema.Literals<readonly ["ui", "processor", "command", "readmodel", "event"]>;
export declare const Frame: Schema.Struct<{
    id: Schema.String;
    kind: Schema.Literals<readonly ["ui", "processor", "command", "readmodel", "event"]>;
    /** Its name, after its namespace and a dot when it has one: `Cart.ItemAdded`. */
    entity: Schema.String;
    /** Starts a new thread of time: nothing feeds it unless it names a source. */
    reset: Schema.optionalKey<Schema.Boolean>;
    sources: Schema.optionalKey<Schema.$Array<Schema.String>>;
    /** The data block it shows. */
    ref: Schema.optionalKey<Schema.String>;
    dataType: Schema.optionalKey<Schema.String>;
    /** Data of its own, shown when it names no block. */
    data: Schema.optionalKey<Schema.String>;
}>;
export declare const Data: Schema.Struct<{
    id: Schema.String;
    dataType: Schema.optionalKey<Schema.String>;
    value: Schema.String;
}>;
export declare const Note: Schema.Struct<{
    frame: Schema.String;
    dataType: Schema.optionalKey<Schema.String>;
    text: Schema.String;
}>;
export declare const Specification: Schema.Struct<{
    frame: Schema.String;
    given: Schema.$Array<Schema.Struct<{
        kind: Schema.Literals<readonly ["ui", "processor", "command", "readmodel", "event"]>;
        name: Schema.String;
    }>>;
    when: Schema.optionalKey<Schema.$Array<Schema.Struct<{
        kind: Schema.Literals<readonly ["ui", "processor", "command", "readmodel", "event"]>;
        name: Schema.String;
    }>>>;
    then: Schema.$Array<Schema.Struct<{
        kind: Schema.Literals<readonly ["ui", "processor", "command", "readmodel", "event"]>;
        name: Schema.String;
    }>>;
}>;
declare const _Model: Schema.Struct<{
    readonly title: Schema.optionalKey<Schema.String>;
    readonly description: Schema.optionalKey<Schema.String>;
    readonly look: Schema.optionalKey<Schema.Codec<import("@effect-diagram/scene/Look").Override, unknown, never, never>>;
    readonly layout: Schema.optionalKey<Schema.Codec<import("@effect-diagram/layout/Layout").Settings, import("@effect-diagram/layout/Layout").Settings, never, never>>;
} & {
    /** Names declared with `entity`; not drawn. */
    entities: Schema.optionalKey<Schema.$Array<Schema.String>>;
    frames: Schema.$Array<Schema.Struct<{
        id: Schema.String;
        kind: Schema.Literals<readonly ["ui", "processor", "command", "readmodel", "event"]>;
        /** Its name, after its namespace and a dot when it has one: `Cart.ItemAdded`. */
        entity: Schema.String;
        /** Starts a new thread of time: nothing feeds it unless it names a source. */
        reset: Schema.optionalKey<Schema.Boolean>;
        sources: Schema.optionalKey<Schema.$Array<Schema.String>>;
        /** The data block it shows. */
        ref: Schema.optionalKey<Schema.String>;
        dataType: Schema.optionalKey<Schema.String>;
        /** Data of its own, shown when it names no block. */
        data: Schema.optionalKey<Schema.String>;
    }>>;
    data: Schema.optionalKey<Schema.$Array<Schema.Struct<{
        id: Schema.String;
        dataType: Schema.optionalKey<Schema.String>;
        value: Schema.String;
    }>>>;
    notes: Schema.optionalKey<Schema.$Array<Schema.Struct<{
        frame: Schema.String;
        dataType: Schema.optionalKey<Schema.String>;
        text: Schema.String;
    }>>>;
    specifications: Schema.optionalKey<Schema.$Array<Schema.Struct<{
        frame: Schema.String;
        given: Schema.$Array<Schema.Struct<{
            kind: Schema.Literals<readonly ["ui", "processor", "command", "readmodel", "event"]>;
            name: Schema.String;
        }>>;
        when: Schema.optionalKey<Schema.$Array<Schema.Struct<{
            kind: Schema.Literals<readonly ["ui", "processor", "command", "readmodel", "event"]>;
            name: Schema.String;
        }>>>;
        then: Schema.$Array<Schema.Struct<{
            kind: Schema.Literals<readonly ["ui", "processor", "command", "readmodel", "event"]>;
            name: Schema.String;
        }>>;
    }>>>;
}>;
export interface EventModeling extends M.Of<typeof _Model> {
}
export type Frame = typeof Frame.Type;
export type Kind = typeof Kind.Type;
export type Specification = typeof Specification.Type;
export declare const Model: Schema.Codec<EventModeling, unknown>;
export {};
