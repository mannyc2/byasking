import * as Problem from "@effect-diagram/doc/Problem";
import * as Look from "@effect-diagram/scene/Look";
import * as Result from "effect/Result";
import * as Schema from "effect/Schema";
import type { Diagram } from "./diagramTypes.js";
import type { Story } from "./storyTypes.js";
/** An entry after the base as data: a layer's model, or a scenario's or a step's patch. */
export declare const EntrySpec: Schema.Union<readonly [Schema.TaggedStruct<"Layer", {
    readonly id: Schema.String;
    readonly model: Schema.Unknown;
    readonly look: Schema.optionalKey<Schema.Codec<Look.Override, unknown, never, never>>;
    readonly transition: Schema.optionalKey<Schema.Struct<{
        readonly duration: Schema.optionalKey<Schema.Finite>;
        readonly curve: Schema.optionalKey<Schema.Codec<Look.CurveSpec, Look.CurveSpec, never, never>>;
    }>>;
    readonly hold: Schema.optionalKey<Schema.Finite>;
}>, Schema.TaggedStruct<"Scenario", {
    readonly id: Schema.String;
    readonly patch: Schema.$Array<Schema.Union<readonly [Schema.Struct<{
        readonly op: Schema.Literal<"add">;
        readonly path: Schema.String;
        readonly value: Schema.Codec<Schema.Json, Schema.Json, never, never>;
        readonly description: Schema.optionalKey<Schema.String>;
    }>, Schema.Struct<{
        readonly op: Schema.Literal<"remove">;
        readonly path: Schema.String;
        readonly description: Schema.optionalKey<Schema.String>;
    }>, Schema.Struct<{
        readonly op: Schema.Literal<"replace">;
        readonly path: Schema.String;
        readonly value: Schema.Codec<Schema.Json, Schema.Json, never, never>;
        readonly description: Schema.optionalKey<Schema.String>;
    }>]>>;
    readonly look: Schema.optionalKey<Schema.Codec<Look.Override, unknown, never, never>>;
    readonly transition: Schema.optionalKey<Schema.Struct<{
        readonly duration: Schema.optionalKey<Schema.Finite>;
        readonly curve: Schema.optionalKey<Schema.Codec<Look.CurveSpec, Look.CurveSpec, never, never>>;
    }>>;
    readonly hold: Schema.optionalKey<Schema.Finite>;
}>, Schema.TaggedStruct<"Step", {
    readonly id: Schema.String;
    readonly patch: Schema.$Array<Schema.Union<readonly [Schema.Struct<{
        readonly op: Schema.Literal<"add">;
        readonly path: Schema.String;
        readonly value: Schema.Codec<Schema.Json, Schema.Json, never, never>;
        readonly description: Schema.optionalKey<Schema.String>;
    }>, Schema.Struct<{
        readonly op: Schema.Literal<"remove">;
        readonly path: Schema.String;
        readonly description: Schema.optionalKey<Schema.String>;
    }>, Schema.Struct<{
        readonly op: Schema.Literal<"replace">;
        readonly path: Schema.String;
        readonly value: Schema.Codec<Schema.Json, Schema.Json, never, never>;
        readonly description: Schema.optionalKey<Schema.String>;
    }>]>>;
    readonly look: Schema.optionalKey<Schema.Codec<Look.Override, unknown, never, never>>;
    readonly transition: Schema.optionalKey<Schema.Struct<{
        readonly duration: Schema.optionalKey<Schema.Finite>;
        readonly curve: Schema.optionalKey<Schema.Codec<Look.CurveSpec, Look.CurveSpec, never, never>>;
    }>>;
    readonly hold: Schema.optionalKey<Schema.Finite>;
}>]>;
export type EntrySpec = typeof EntrySpec.Type;
/** A story as data: its type's name, its base (id and encoded model) and its later entries in order. */
export declare const SpecSchema: Schema.Struct<{
    readonly type: Schema.String;
    readonly base: Schema.Struct<{
        readonly id: Schema.String;
        readonly model: Schema.Unknown;
        readonly look: Schema.optionalKey<Schema.Codec<Look.Override, unknown, never, never>>;
        readonly transition: Schema.optionalKey<Schema.Struct<{
            readonly duration: Schema.optionalKey<Schema.Finite>;
            readonly curve: Schema.optionalKey<Schema.Codec<Look.CurveSpec, Look.CurveSpec, never, never>>;
        }>>;
        readonly hold: Schema.optionalKey<Schema.Finite>;
    }>;
    readonly entries: Schema.$Array<Schema.Union<readonly [Schema.TaggedStruct<"Layer", {
        readonly id: Schema.String;
        readonly model: Schema.Unknown;
        readonly look: Schema.optionalKey<Schema.Codec<Look.Override, unknown, never, never>>;
        readonly transition: Schema.optionalKey<Schema.Struct<{
            readonly duration: Schema.optionalKey<Schema.Finite>;
            readonly curve: Schema.optionalKey<Schema.Codec<Look.CurveSpec, Look.CurveSpec, never, never>>;
        }>>;
        readonly hold: Schema.optionalKey<Schema.Finite>;
    }>, Schema.TaggedStruct<"Scenario", {
        readonly id: Schema.String;
        readonly patch: Schema.$Array<Schema.Union<readonly [Schema.Struct<{
            readonly op: Schema.Literal<"add">;
            readonly path: Schema.String;
            readonly value: Schema.Codec<Schema.Json, Schema.Json, never, never>;
            readonly description: Schema.optionalKey<Schema.String>;
        }>, Schema.Struct<{
            readonly op: Schema.Literal<"remove">;
            readonly path: Schema.String;
            readonly description: Schema.optionalKey<Schema.String>;
        }>, Schema.Struct<{
            readonly op: Schema.Literal<"replace">;
            readonly path: Schema.String;
            readonly value: Schema.Codec<Schema.Json, Schema.Json, never, never>;
            readonly description: Schema.optionalKey<Schema.String>;
        }>]>>;
        readonly look: Schema.optionalKey<Schema.Codec<Look.Override, unknown, never, never>>;
        readonly transition: Schema.optionalKey<Schema.Struct<{
            readonly duration: Schema.optionalKey<Schema.Finite>;
            readonly curve: Schema.optionalKey<Schema.Codec<Look.CurveSpec, Look.CurveSpec, never, never>>;
        }>>;
        readonly hold: Schema.optionalKey<Schema.Finite>;
    }>, Schema.TaggedStruct<"Step", {
        readonly id: Schema.String;
        readonly patch: Schema.$Array<Schema.Union<readonly [Schema.Struct<{
            readonly op: Schema.Literal<"add">;
            readonly path: Schema.String;
            readonly value: Schema.Codec<Schema.Json, Schema.Json, never, never>;
            readonly description: Schema.optionalKey<Schema.String>;
        }>, Schema.Struct<{
            readonly op: Schema.Literal<"remove">;
            readonly path: Schema.String;
            readonly description: Schema.optionalKey<Schema.String>;
        }>, Schema.Struct<{
            readonly op: Schema.Literal<"replace">;
            readonly path: Schema.String;
            readonly value: Schema.Codec<Schema.Json, Schema.Json, never, never>;
            readonly description: Schema.optionalKey<Schema.String>;
        }>]>>;
        readonly look: Schema.optionalKey<Schema.Codec<Look.Override, unknown, never, never>>;
        readonly transition: Schema.optionalKey<Schema.Struct<{
            readonly duration: Schema.optionalKey<Schema.Finite>;
            readonly curve: Schema.optionalKey<Schema.Codec<Look.CurveSpec, Look.CurveSpec, never, never>>;
        }>>;
        readonly hold: Schema.optionalKey<Schema.Finite>;
    }>]>>;
}>;
export type Spec = typeof SpecSchema.Type;
/**
 * A story as data. A scenario and a step keep the patch they were given, or the diff `differ` takes when they were
 * given a function; a transition keeps its length and a named curve (a curve or matching made of code has no data).
 */
export declare const toSpec: <M, E>(self: Story<M, E>) => Spec;
/**
 * A story from its data: refused if it is for another type, then the base and every layer's model checked through
 * the diagram (the first that fails fails it, with its problems), each scenario and step's patch applied as
 * `Story.scenario` and `Story.step` apply one.
 */
export declare const fromSpec: <M, E>(diagram: Diagram<M, E>, spec: Spec) => Result.Result<Story<M, E>, Problem.DiagramError>;
