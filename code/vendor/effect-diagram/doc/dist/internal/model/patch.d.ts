import * as Result from "effect/Result";
import * as Schema from "effect/Schema";
import * as Keys from "./keys.js";
/** One operation; `description` says why, in words an agent can relay. */
export declare const Operation: Schema.Union<readonly [Schema.Struct<{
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
}>]>;
export type Operation = typeof Operation.Type;
/** A patch: operations applied in order. Structurally an Effect `JsonPatch.JsonPatch`. */
export declare const Patch: Schema.$Array<Schema.Union<readonly [Schema.Struct<{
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
export type Patch = typeof Patch.Type;
/** An operation whose path is an index path, as code computes it. */
type Indexed = {
    readonly path: Keys.Path;
    readonly description?: string;
} & ({
    readonly op: "add" | "replace";
    readonly value: Schema.Json;
} | {
    readonly op: "remove";
});
/** Applies one operation whose path is already an RFC 6901 index pointer (boundary adapter around throwing `JsonPatch.apply`). */
export declare const stepAt: (doc: Schema.Json, op: Operation, path: string) => Result.Result<Schema.Json, string>;
/**
 * Writes a patch over a working copy of `doc`: each operation's path is turned into tokens against the copy as it is
 * when that operation lands, then the operation lands. A failed operation leaves the working copy intact (never
 * reverting earlier changes) and returns `false`.
 */
export declare const writer: (colls: ReadonlyArray<Keys.Coll>, doc: unknown) => {
    out: ({
        readonly path: string;
        readonly op: "add";
        readonly value: Schema.Json;
        readonly description?: string;
    } | {
        readonly path: string;
        readonly op: "remove";
        readonly description?: string;
    } | {
        readonly path: string;
        readonly op: "replace";
        readonly value: Schema.Json;
        readonly description?: string;
    })[];
    doc: () => unknown;
    /** An index path becomes tokens here; a pointer (a fix found against the copy as it stands) is kept. */
    push: (op: Indexed | Operation) => boolean;
};
/** Applies a patch with no check, resolving id-pointers against the document as it changes. */
export declare const apply: (colls: ReadonlyArray<Keys.Coll>, doc: unknown, patch: Patch) => {
    at: number;
    message: string;
    doc?: never;
} | {
    doc: Schema.Json;
    at?: never;
    message?: never;
};
export {};
