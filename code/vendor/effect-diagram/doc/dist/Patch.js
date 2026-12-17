/**
 * One value for every change. A checker's fix, an editor action, a drop, an undo step, a form's restatement of a
 * model, a board restyle and an agent's edit are all RFC 6902 JSON Patches over the model's encoded JSON. Paths
 * may be id-pointers (`/edges/approved->receipt/to`). `apply` re-checks through the diagram's Schema, so a patch
 * never leaves an invalid model behind; `applyUnchecked` is for a document that need not check yet. Effect's
 * `JsonPatch` covers add, remove and replace; so does this module.
 *
 * @since 1.0.0
 */
import * as Array from "effect/Array";
import { dual, pipe } from "effect/Function";
import * as Option from "effect/Option";
import * as Predicate from "effect/Predicate";
import * as Record from "effect/Record";
import * as Reducer from "effect/Reducer";
import * as Result from "effect/Result";
import * as Schema from "effect/Schema";
import * as TextDiff from "effect/TextDiff";
import * as Check from "./internal/model/check.js";
import * as Keys from "./internal/model/keys.js";
import * as Plain from "./internal/model/patch.js";
import * as Part from "./Part.js";
export { Operation, Patch } from "./internal/model/patch.js";
/**
 * Whether two values are the same as a patch sees them: records, arrays, Map, Set, Date and RegExp compared deeply,
 * cycles guarded, and a key whose value is undefined taken as absent (`{ a: 1, b: undefined }` is `{ a: 1 }`).
 */
export const same = Keys.same;
/** A value as an operation carries it: itself when it is JSON, null for nothing, else its text (a bigint). */
export const toJson = Keys.toJson;
export const empty = [];
/** Concatenation. */
export const combine = /*#__PURE__*/ dual(2, (self, that) => [...self, ...that]);
/** Concatenation as a Reducer: an undo history folds with it. */
export const ReducerConcat = /*#__PURE__*/ Reducer.make(combine, empty);
const decodeOps = /*#__PURE__*/ Schema.decodeUnknownResult(Plain.Patch, { errors: "all" });
const decodePatch = (patch) => {
    const ops = decodeOps(patch);
    const rfc = "the patch is not a list of RFC 6902 add, remove and replace operations";
    return Result.isFailure(ops)
        ? Check.wrong("", `${rfc}: ${Check.format(ops.failure.issue)}`)
        : Result.succeed(ops.success);
};
/** Applies operations as they are, with no check; a failed one is a problem at its path. */
const plain = (colls, doc, ops) => {
    const r = Plain.apply(colls, doc, ops);
    return "doc" in r ? Result.succeed(r.doc) : Check.wrong(ops[r.at]?.path ?? "", r.message);
};
/**
 * Applies operations with no check; a failed one is a problem at its path. An agent's operations are decoded before
 * any applies: an unknown `op` or a missing `value` changes nothing.
 */
const run = (colls, doc, patch) => Result.flatMap(decodePatch(patch), (ops) => plain(colls, doc, ops));
/**
 * Applies a patch to the encoded model, then decodes through the diagram, so every check runs. One `apply(diagram)`
 * encodes a model once however many patches it is given (a part's moves try each choice on the one encoding):
 * `JsonPatch` copies what an operation changes, so no patch writes the encoding another reads.
 */
export const apply = (diagram) => {
    // Benign memo (PAT-19): a model's encoding is a pure function of it, kept no longer than the model is.
    const encoded = new WeakMap();
    const encode = (model) => {
        if (!Predicate.isObject(model))
            return Check.encode(diagram.schema, model);
        const known = encoded.get(model);
        if (known !== undefined)
            return known;
        const doc = Check.encode(diagram.schema, model);
        encoded.set(model, doc);
        return doc;
    };
    return dual(2, (model, patch) => Result.flatMap(run(diagram.collections, encode(model), patch), (doc) => Check.check(diagram.schema, doc)));
};
/**
 * Applies a patch to input that does not decode yet, then checks it: how a checker's fix reaches a broken model
 * (id-pointers resolve against the raw input). Past `maxParts` it fails `too-large`.
 */
export const applyUnknown = (diagram) => (input, patch, options) => Option.match(Check.overParts(diagram.catalog, input, options?.budget), {
    onSome: (e) => Result.fail(e),
    onNone: () => Result.flatMap(run(diagram.collections, input, patch), (doc) => Check.check(diagram.schema, doc, options?.budget))
});
/**
 * Applies a patch to input that need not decode, and checks nothing: the document it gives back need not decode
 * either. How a checker's fix lands on a broken model before the next is found, or an editor builds a document an
 * operation at a time. Id-pointers resolve against the input as each operation finds it, and a failed operation is a
 * problem at its path. The operations are taken as typed: decode a patch that arrives as JSON with the `Patch` Schema
 * first, which `apply` and `applyUnknown` do themselves.
 *
 * @stability unstable
 */
export const applyUnchecked = (diagram) => (input, patch) => plain(diagram.collections, input, patch);
/** A record's own keys with a value: an undefined value is an absent key, as in JSON text. */
const present = (r) => Array.filter(Record.keys(r), (k) => r[k] !== undefined);
/** Field operations from one record to another: nested records recurse, anything else is replaced whole. */
const fields = (base, a, b, w) => {
    const had = new Set(present(a));
    const has = new Set(present(b));
    for (const k of had)
        if (!has.has(k))
            w.push({ op: "remove", path: [...base, k] });
    for (const k of has) {
        const was = a[k];
        const now = b[k];
        if (!had.has(k))
            w.push({ op: "add", path: [...base, k], value: Keys.toJson(now) });
        else if (Keys.isRec(was) && Keys.isRec(now))
            fields([...base, k], was, now, w);
        else if (!Keys.same(was, now))
            w.push({ op: "replace", path: [...base, k], value: Keys.toJson(now) });
    }
};
/** The patch from one encoded document to another: elements matched by key, nested records field by field. */
const between = (colls, a, b) => {
    if (!Keys.isRec(a) || !Keys.isRec(b)) {
        return Keys.same(a, b)
            ? []
            : [{ op: "replace", path: "", value: Keys.toJson(b) }];
    }
    const w = Plain.writer(colls, a);
    const rest = { ...b };
    for (const coll of colls) {
        const was = a[coll.key];
        const now = b[coll.key];
        if (!Array.isArray(was) || !Array.isArray(now))
            continue;
        delete rest[coll.key];
        let at = 0;
        let i = 0;
        let j = 0;
        for (const edit of TextDiff.diff(Keys.keysOf(was, coll), Keys.keysOf(now, coll), { maxEdits: 2_000 })) {
            for (let n = 0; n < edit.items.length; n++) {
                const x = edit._tag === "Insert" ? undefined : was[i++];
                const y = edit._tag === "Delete" ? undefined : now[j++];
                const path = [coll.key, at];
                if (edit._tag === "Delete")
                    w.push({ op: "remove", path });
                else if (edit._tag === "Insert")
                    w.push({ op: "add", path, value: Keys.toJson(y) });
                else if (Keys.isRec(x) && Keys.isRec(y))
                    fields(path, x, y, w);
                else if (!Keys.same(x, y))
                    w.push({ op: "replace", path, value: Keys.toJson(y) });
                if (edit._tag !== "Delete")
                    at++;
            }
        }
    }
    fields([], Record.filter(a, (_, k) => k in rest || !(k in b)), rest, w);
    return w.out;
};
/**
 * The patch from `before` to `after`; collection elements are matched by id (`TextDiff` over their keys), so a
 * reorder is a few operations. Each path names its element by key as the document stands when it applies.
 */
export const diff = (diagram) => (before, after) => between(diagram.collections, Check.encode(diagram.schema, before), Check.encode(diagram.schema, after));
/** The patch that undoes `patch` when it was applied to `before`, or a `DiagramError` if `patch` does not apply. */
export const invert = (diagram) => (before, patch) => {
    const colls = diagram.collections;
    const doc = Check.encode(diagram.schema, before);
    return Result.map(run(colls, doc, patch), (after) => between(colls, after, doc));
};
/** Renames a part and every reference to it, found through the catalog. */
export const rename = (diagram) => (model, part, id) => {
    const cat = diagram.catalog;
    const colls = diagram.collections;
    const doc = Check.encode(diagram.schema, model);
    const found = Keys.idField(colls, part.collection);
    const index = Keys.indexOf(colls, doc, part.collection, part.id);
    if (Option.isNone(found) || index < 0)
        return [];
    const field = found.value;
    const old = Keys.valueAt(doc, [part.collection, index, field]);
    const w = Plain.writer(colls, doc);
    const description = `renames ${part.id} to ${id}`;
    w.push({ op: old === undefined ? "add" : "replace", path: [part.collection, index, field], value: id, description });
    for (const { site, i, path, v } of typeof old === "string" ? Keys.references(cat.refs, doc) : []) {
        if (v === old && site.to.includes(part.collection)) {
            w.push({ op: "replace", path: [site.from, i, ...path], value: id });
        }
    }
    return w.out;
};
/** Removes a part and what depends on it: parts that must name it go too; optional references to it are unset. */
export const remove = (diagram) => (model, part) => {
    const cat = diagram.catalog;
    const colls = diagram.collections;
    const doc = Check.encode(diagram.schema, model);
    const refs = Keys.references(cat.refs, doc);
    const tests = Check.elementTests(diagram.schema);
    // The parts that go, and the unique holder paths each part that stays unsets, both keyed `collection/index`.
    const gone = new Map();
    const unsets = new Map();
    const visit = (key, index) => {
        if (index < 0 || gone.has(`${key}/${index}`))
            return;
        gone.set(`${key}/${index}`, [key, index]);
        const id = Keys.valueAt(doc, [key, index, Option.getOrElse(Keys.idField(colls, key), () => "")]);
        for (const { site, e, i, path, v } of typeof id === "string" ? refs : []) {
            if (v !== id || !site.to.includes(key))
                continue;
            const holder = Check.holder(site, path, tests, e);
            const at = `${site.from}/${i}`;
            if (holder.length === 0)
                visit(site.from, i);
            else {
                const entry = unsets.get(at) ?? { key: site.from, index: i, paths: new Map() };
                entry.paths.set(Keys.pointer(holder), holder);
                unsets.set(at, entry);
            }
        }
    };
    visit(part.collection, Keys.indexOf(colls, doc, part.collection, part.id));
    // An element whose combined unsets would break it (a reference optional in one union member, required in another) goes whole.
    for (let changed = true; changed;) {
        changed = false;
        for (const [at, { key, index, paths }] of unsets) {
            if (gone.has(at) || !Check.breaks(tests, key, Keys.valueAt(doc, [key, index]), [...paths.values()]))
                continue;
            visit(key, index);
            changed = true;
        }
    }
    const w = Plain.writer(colls, doc);
    const stays = Array.flatMap(Array.fromIterable(unsets), ([at, u]) => gone.has(at)
        ? []
        : pipe(Array.fromIterable(u.paths.values()), Array.map((p) => [u.key, u.index, ...p])));
    for (const path of Check.prunePaths([...gone.values(), ...stays]))
        w.push({ op: "remove", path });
    return w.out;
};
/** Rewrites id-pointer paths to index paths against a model (what `apply` does first), validating once. */
export const resolve = (diagram) => (model, patch) => Result.flatMap(decodePatch(patch), (ops) => {
    const doc = Check.encode(diagram.schema, model);
    if (!Keys.isJson(doc))
        return Check.wrong("", "the document is not JSON");
    const colls = diagram.collections;
    let at = doc;
    const out = [];
    for (const op of ops) {
        const path = Keys.resolvePath(colls, at, op.path);
        if (path === undefined)
            return Check.wrong(op.path, `${op.path} names no part`);
        const next = Plain.stepAt(at, op, path);
        if (Result.isFailure(next))
            return Check.wrong(op.path, next.failure);
        out.push({ ...op, path });
        at = next.success;
    }
    return Result.succeed(out);
});
/**
 * Patches as Effect's `Differ` for a type's models: `diff` is `Patch.diff`, `combine` concatenation, and `patch` is
 * `Patch.apply`, a patch that does not apply leaving the model as it was. `patch(a, diff(a, b))` is `b` for models
 * that encode and decode back.
 */
export const differ = (diagram) => {
    const changes = diff(diagram);
    const applied = apply(diagram);
    return {
        empty,
        diff: (before, after) => changes(before, after),
        combine: (first, second) => combine(first, second),
        patch: (model, patch) => Result.getOrElse(applied(model, patch), () => model)
    };
};
/**
 * Where index `j` on an array lands once another operation adds or removes the element at index `n` there. An add
 * moves what sits past `n` up one, and what sits at `n` too, unless it is an insert there that stays ahead of the
 * add (one not `after` it). A remove moves what sits past `n` down one and takes what sits at `n` (-1), unless it is
 * an insert there.
 */
const shiftIndex = (j, n, change) => {
    if (change.add) {
        const movesUp = j > n || (j === n && (!change.insert || change.after));
        return movesUp ? j + 1 : j;
    }
    if (j === n && !change.insert)
        return -1;
    return j > n ? j - 1 : j;
};
/**
 * `a` moved past `b`, both made against one document: a position on the array `b` adds to or removes from shifts
 * (an insert at `b`'s own position goes after it when `after`); undefined when `b` removed or replaced an ancestor
 * of what `a` reaches, or removed what `a` reaches. Index tokens are `Part.isIndex`'s, as `Patch.resolve` reads
 * them: `01` names a key, never an index.
 */
const past = (a, b, after) => {
    // The token `b` changes, and `a`'s at the same depth; `a` is moved only where both sit in one parent.
    const depth = b.path.length - 1;
    const changed = b.path[depth];
    const mine = a.path[depth];
    const sameParent = !Array.some(b.path, (token, i) => i < depth && token !== a.path[i]);
    if (changed === undefined || mine === undefined || !sameParent)
        return a;
    if (b.op === "replace")
        return b.path.length < a.path.length && mine === changed ? undefined : a;
    const insert = a.op === "add" && a.path.length === b.path.length;
    if (!Part.isIndex(changed) || !Part.isIndex(mine)) {
        return b.op === "remove" && mine === changed && !insert ? undefined : a;
    }
    const from = Number(mine);
    const to = shiftIndex(from, Number(changed), { add: b.op === "add", insert, after });
    if (to < 0)
        return undefined;
    return to === from ? a : { op: a.op, path: Array.map(a.path, (token, i) => (i === depth ? `${to}` : token)) };
};
/**
 * A patch made against a document, moved past `over`, a patch that landed on that document first (its paths as
 * positions, each as its operation finds the document): a position on an array `over` adds to or removes from shifts
 * past it, and an insert at the place `over` inserted at goes after it. None when `over` removed or replaced what the
 * patch reaches: the patch no longer says what it meant. An operation `options.fixed` names is kept as written.
 */
export const rebase = /*#__PURE__*/ dual((args) => Array.isArray(args[0]) && Array.isArray(args[1]), (self, over, options) => {
    const fixed = options?.fixed ?? (() => false);
    const made = Array.map(self, (op) => ({ op: op.op, path: Keys.tokens(op.path) }));
    const ops = [...made];
    for (const landed of over) {
        let b = { op: landed.op, path: Keys.tokens(landed.path) };
        for (let i = 0; i < ops.length && b !== undefined; i++) {
            const a = ops[i];
            if (a === undefined || fixed(a.path))
                continue;
            const moved = past(a, b, true);
            if (moved === undefined)
                return Option.none();
            b = past(b, a, false);
            ops[i] = moved;
        }
    }
    return Option.some(Array.map(self, (op, i) => {
        const moved = ops[i];
        return moved === undefined || moved === made[i] ? op : { ...op, path: Part.pointer(moved.path) };
    }));
});
