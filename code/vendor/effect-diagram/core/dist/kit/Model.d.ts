import * as Schema from "effect/Schema";
import type * as SchemaAST from "effect/SchemaAST";
/** Decoded type of a schema, for nominal `export interface X extends M.Of<typeof _X> {}` declarations. */
export type Of<S extends Schema.Top> = S["Type"];
/** A description as an annotation: `schema.annotate(said("…"))`. */
export declare const said: (description: string) => {
    description: string;
};
/** An optional key: the field may be left out (`Schema.optionalKey`). */
export declare const opt: <S extends Schema.Top>(schema: S) => Schema.optionalKey<S>;
/** A record of strings by string, as a part's free-form attributes. */
export declare const StringMap: Schema.$Record<Schema.String, Schema.String>;
/** An optional string field with no description (`optStr()`). */
export declare const str: Schema.optionalKey<Schema.String>;
/** An optional boolean field with no description (`optBool()`). */
export declare const bool: Schema.optionalKey<Schema.Boolean>;
/** An optional list of strings with no description (`optStrings()`). */
export declare const strs: Schema.optionalKey<Schema.$Array<Schema.String>>;
/** An optional part id with no description (`optId()`). */
export declare const idOpt: Schema.optionalKey<Schema.String>;
/** Numbers from `minimum` to `maximum` (when given), both included. */
export declare const range: (minimum: number, maximum?: number) => SchemaAST.Filter<number>;
/** Lists of at least `n` items. */
export declare const minItems: (n: number) => SchemaAST.Filter<readonly unknown[]>;
/** Lists of strings with no value twice. */
export declare const uniqueStrings: SchemaAST.Filter<readonly string[]>;
/** A required string of at least one character, described by `d`. */
export declare const nonEmpty: (d?: string) => Schema.String;
/** A required string, described by `d`. */
export declare const text: (d?: string) => Schema.String;
/** An optional string, described by `d`; without one, `str`. */
export declare const optStr: (d?: string) => Schema.optionalKey<Schema.String>;
/** An optional boolean, described by `d`; without one, `bool`. */
export declare const optBool: (d?: string) => Schema.optionalKey<Schema.Boolean>;
/** An optional list of strings, described by `d`; without one, `strs`. */
export declare const optStrings: (d?: string) => Schema.optionalKey<Schema.$Array<Schema.String>>;
/** Required/optional `Part.Id`, described via `annotateKey` so `$defs.Id` is never duplicated. */
export declare const id: (d?: string) => Schema.String;
/** An optional part id, described on its key as `id` is; without a description, `idOpt`. */
export declare const optId: (d?: string) => Schema.optionalKey<Schema.String>;
/**
 * An optional reference to a part of the collection `to` (or one of several), by id (`Part.ref`); `parent` marks
 * containment: the part sits inside the one it names.
 */
export declare const optRef: (to: string | ReadonlyArray<string>, parent?: true) => Schema.optionalKey<Schema.String>;
/** A required integer from `min` to `max` (when given), described by `d`. */
export declare const intRange: (min: number, max?: number, d?: string) => Schema.Int;
/** A required finite number from `min` to `max` (when given), described by `d`. */
export declare const numRange: (min: number, max?: number, d?: string) => Schema.Finite;
/** An optional size in pixels: a finite number from `min` to `max` (when given), described by `d`. */
export declare const px: (min: number, max?: number, d?: string) => Schema.optionalKey<Schema.Finite>;
/** An optional integer from `min` to `max` (when given), described by `d`. */
export declare const optInt: (min: number, max?: number, d?: string) => Schema.optionalKey<Schema.Int>;
/** An optional choice of `literals`, described by `d`. */
export declare const optLit: <const L extends ReadonlyArray<SchemaAST.LiteralValue>>(literals: L, d?: string) => Schema.optionalKey<Schema.Literals<L>>;
/**
 * A struct named in the JSON Schema: `meta` is its identifier (its `$defs` name), or its identifier and a
 * description.
 */
export declare const struct: <F extends Schema.Struct.Fields>(fields: F, meta: string | readonly [identifier: string, description: string]) => Schema.Struct<F>;
/** A line's two ends, `from` and `to`: references to parts of `to`'s collections, each marked as its end. */
export declare const ends: (to: string | ReadonlyArray<string>) => {
    from: Schema.String;
    to: Schema.String;
};
/** A section: an id and the name it shows, as a struct named `identifier`. */
export declare const section: (identifier: string, description: string) => Schema.Struct<{
    id: Schema.String;
    name: Schema.String;
}>;
/** A group's fields: its id, an optional label, and an optional parent group in `collection`. */
export declare const groupFields: (collection: string) => {
    id: Schema.String;
    label: Schema.optionalKey<Schema.String>;
    parent: Schema.optionalKey<Schema.String>;
};
/** A group of the collection `collection`, as a struct named `identifier` (`groupFields`). */
export declare const group: (collection: string, identifier: string, description?: string) => Schema.Struct<{
    id: Schema.String;
    label: Schema.optionalKey<Schema.String>;
    parent: Schema.optionalKey<Schema.String>;
}>;
/** A note's fields: its id, its text, and an optional reference to the part of `target` it is for. */
export declare const noteFields: (target: string | ReadonlyArray<string>) => {
    id: Schema.String;
    text: Schema.String;
    for: Schema.optionalKey<Schema.String>;
};
/** A note on a part of `target`, as a struct named `identifier` (`noteFields`). */
export declare const note: (target: string | ReadonlyArray<string>, identifier?: string) => Schema.Struct<{
    id: Schema.String;
    text: Schema.String;
    for: Schema.optionalKey<Schema.String>;
}>;
/**
 * A diagram's model: the fields every diagram has (`Diagram.fields`: a title, an accessible description, a look
 * override and layout settings) and the type's own, named and titled for its JSON Schema.
 */
export declare const model: <F extends Schema.Struct.Fields>(fields: F, meta: {
    readonly identifier: string;
    readonly title: string;
    readonly description?: string | undefined;
}) => Schema.Struct<{
    readonly title: Schema.optionalKey<Schema.String>;
    readonly description: Schema.optionalKey<Schema.String>;
    readonly look: Schema.optionalKey<Schema.Codec<import("@effect-diagram/scene/Look").Override, unknown, never, never>>;
    readonly layout: Schema.optionalKey<Schema.Codec<import("@effect-diagram/layout/Layout").Settings, import("@effect-diagram/layout/Layout").Settings, never, never>>;
} & F>;
/** Parse a trimmed CSV cell with optional `,` separators as a finite number, keeping invalid text for Schema. */
export declare const csvNumber: (raw: string | undefined) => number | string;
