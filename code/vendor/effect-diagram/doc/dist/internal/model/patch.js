/**
 * The Patch Schemas, apart from Patch.ts so Problem.ts can hold a fix without a module cycle, and the plain half of
 * `Patch`: id-pointers resolved against the document as it changes, then Effect's RFC 6902 add, remove and replace,
 * with no check. Forms and drags apply patches this way; `Patch.apply` adds the Schema check.
 */
import * as JsonPatch from "effect/JsonPatch";
import * as Result from "effect/Result";
import * as Schema from "effect/Schema";
import * as Keys from "./keys.js";
const description = /*#__PURE__*/ Schema.optionalKey(Schema.String);
/** One operation; `description` says why, in words an agent can relay. */
export const Operation = /*#__PURE__*/ Schema.Union([
    /*#__PURE__*/ Schema.Struct({
        op: /*#__PURE__*/ Schema.Literal("add"),
        path: Schema.String,
        value: Schema.Json,
        description
    }),
    /*#__PURE__*/ Schema.Struct({ op: /*#__PURE__*/ Schema.Literal("remove"), path: Schema.String, description }),
    /*#__PURE__*/ Schema.Struct({
        op: /*#__PURE__*/ Schema.Literal("replace"),
        path: Schema.String,
        value: Schema.Json,
        description
    })
]).annotate({ identifier: "PatchOperation" });
/** A patch: operations applied in order. Structurally an Effect `JsonPatch.JsonPatch`. */
export const Patch = /*#__PURE__*/ Schema.Array(Operation).annotate({
    identifier: "Patch",
    description: "RFC 6902 JSON Patch (add, remove, replace); paths may use part ids instead of array positions"
});
/** Applies one operation whose path is already an RFC 6901 index pointer (boundary adapter around throwing `JsonPatch.apply`). */
export const stepAt = (doc, op, path) => {
    try {
        return Result.succeed(JsonPatch.apply([{ ...op, path }], doc));
    }
    catch (e) {
        return Result.fail(`${op.op} at ${op.path}: ${Keys.errorMessage(e)}`);
    }
};
/** One operation on a JSON document, its id-pointer resolved first; `Result` keeps valid string roots distinct from errors. */
const step = (colls, doc, op) => {
    const path = Keys.resolvePath(colls, doc, op.path);
    return path === undefined ? Result.fail(`${op.path} names no part`) : stepAt(doc, op, path);
};
/**
 * Writes a patch over a working copy of `doc`: each operation's path is turned into tokens against the copy as it is
 * when that operation lands, then the operation lands. A failed operation leaves the working copy intact (never
 * reverting earlier changes) and returns `false`.
 */
export const writer = (colls, doc) => {
    let at = Keys.isJson(doc) ? doc : undefined;
    const out = [];
    return {
        out,
        doc: () => at ?? doc,
        /** An index path becomes tokens here; a pointer (a fix found against the copy as it stands) is kept. */
        push: (op) => {
            const path = typeof op.path === "string" ? op.path : Keys.tokenPath(colls, at ?? doc, op.path, op.op === "add");
            const next = { ...op, path };
            if (at === undefined)
                return false;
            const r = step(colls, at, next);
            if (Result.isFailure(r))
                return false;
            at = r.success;
            out.push(next);
            return true;
        }
    };
};
/** Applies a patch with no check, resolving id-pointers against the document as it changes. */
export const apply = (colls, doc, patch) => {
    if (!Keys.isJson(doc))
        return { at: 0, message: "the document is not JSON" };
    let at = doc;
    for (const [i, op] of patch.entries()) {
        const r = step(colls, at, op);
        if (Result.isFailure(r))
            return { at: i, message: r.failure };
        at = r.success;
    }
    return { doc: at };
};
