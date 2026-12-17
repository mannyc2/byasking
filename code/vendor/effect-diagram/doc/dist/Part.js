/**
 * Parts are what a model names: nodes, edges, tasks, slices, lanes. A model Schema marks each top-level array of
 * parts with `Part.collection` and each id field that names another part with `Part.ref`. One walk of the Schema
 * AST turns those two annotations into a `Catalog`, and the catalog drives everything generic:
 *
 * - duplicate and dangling id checks, with fixes, and renames that follow every reference;
 * - drag gestures (drop into, reorder, free move), morph matching and mark ids;
 * - the graph view, random valid models, the line form, and the generic `network` drawing;
 * - one selector language (`Select`) shared by layout rules, look rules, highlighting and agents;
 * - id-pointers (`/nodes/review/label`), so an agent never counts array positions.
 *
 * @since 1.0.0
 */
import * as Array from "effect/Array";
import { memoize } from "effect/Function";
import * as Number from "effect/Number";
import * as Optic from "effect/Optic";
import * as Option from "effect/Option";
import * as Record from "effect/Record";
import * as Result from "effect/Result";
import * as Schema from "effect/Schema";
import * as SchemaIssue from "effect/SchemaIssue";
import * as String from "effect/String";
import * as Keys from "./internal/model/keys.js";
// Parts as text, each form with one codec: a part key (`collection/id`), a mark id (`nodes/review#label`) and an
// id-pointer (`/nodes/review/label`), with the index test every pointer reader shares (`"01"` is no index); and the
// catalog's references read by part (`refsFrom`, `fieldRefs`, `parentRef`, `resolveRef`).
export { fieldRefs, fromKey, IdPointerFromString, isIndex, key, markId, MarkIdFromString, parentRef, parentRefs, parseMarkId, PartKeyFromString, refsFrom, resolveRef } from "./internal/model/ref.js";
/** An id: letters, digits, `_`, `-` and `.`, not starting with `-`. The pattern reaches JSON Schema. */
export const Id = /*#__PURE__*/ Schema.String.check(
/*#__PURE__*/ Schema.isPattern(/^[\p{L}\p{N}_.][\p{L}\p{N}_.-]*$/u, {
    // Effect's generator cannot draw from `\p{...}` classes, so random ids are ASCII, which the pattern accepts.
    arbitraryConstraint: { patterns: [{ source: "^[A-Za-z0-9_.][A-Za-z0-9_.-]{0,7}$", flags: "" }] }
})).annotate({ identifier: "Id" });
/** A branded part key (`collection/id`). */
export const PartKey = /*#__PURE__*/ Schema.String.check(
/*#__PURE__*/ Schema.makeFilter((s) => Option.exists(String.indexOf(s, "/"), Number.isGreaterThan(0)) ? undefined : "expected collection/id")).pipe(/*#__PURE__*/ Schema.brand("PartKey")).annotate({ identifier: "PartKey" });
/** A branded RFC 6901 JSON Pointer (`""` or starting with `/`, with `~` only as `~0` or `~1`). */
export const JsonPointer = /*#__PURE__*/ Schema.String.check(
/*#__PURE__*/ Schema.makeFilter((s) => (Keys.isPointer(s) ? undefined : "expected an RFC 6901 JSON Pointer"))).pipe(/*#__PURE__*/ Schema.brand("JsonPointer")).annotate({ identifier: "JsonPointer" });
/** Marks an array of parts. */
export const collection = (item, options) => Schema.Array(item).annotate({ "diagram/collection": { ...options, id: options.id ?? "id" } });
/** An id field that names a part of the collection `to` (or of one of several). */
export const ref = (to, options) => Schema.String.annotate({
    "diagram/ref": { ...options, to },
    description: `Id of a part in ${typeof to === "string" ? to : Array.join(to, " or ")}`
});
/**
 * A model check: following `field` within one collection never loops (a group inside itself). Uses the collection's
 * declared key field (first-wins on duplicates) and reports each loop once at its closer with a fix that clears `field`.
 */
export const acyclic = (collection, field) => Schema.makeFilter((input, ast) => {
    let idField = "id";
    Keys.eachCollection(ast, (key, _, ann) => {
        if (key === collection && isCollectionAnnotation(ann))
            idField = ann.id;
    });
    const next = new Map();
    const index = new Map();
    Array.forEach(Keys.elementsOf(input, collection), (e, i) => {
        if (!Keys.isRec(e) || !Record.has(e, idField))
            return;
        const id = e[idField];
        if (typeof id !== "string" || index.has(id))
            return;
        index.set(id, i);
        const to = Record.has(e, field) ? e[field] : undefined;
        if (typeof to === "string")
            next.set(id, to);
    });
    const issues = [];
    const done = new Set();
    for (const start of next.keys()) {
        if (done.has(start))
            continue;
        const path = [];
        const pos = new Map();
        for (let at = start; at !== undefined && !done.has(at); at = next.get(at)) {
            const loop = pos.get(at);
            if (loop === undefined) {
                pos.set(at, path.length);
                path.push(at);
            }
            else {
                // The part that closes the loop: the last one walked, which `index` holds (first-wins on duplicates).
                const closer = path.at(-1) ?? at;
                const ring = path.slice(loop);
                const fix = [{
                        op: "remove",
                        path: Keys.pointer([collection, closer, field]),
                        description: `clears ${field} to break the loop`
                    }];
                issues.push({
                    path: [collection, index.get(closer) ?? 0, field],
                    issue: new SchemaIssue.InvalidValue({
                        message: `${collection} ${Array.join([...ring, at], " > ")} loops`,
                        "diagram/code": "cycle",
                        "diagram/related": ring,
                        "diagram/fix": fix
                    })
                });
                break;
            }
        }
        for (const p of path)
            done.add(p);
    }
    return issues.length === 0 ? undefined : issues;
});
const isRefAnnotation = (u) => Keys.isRec(u) && (typeof u["to"] === "string" || Keys.isStrings(u["to"]));
const isCollectionAnnotation = (u) => Keys.isRec(u) && typeof u["id"] === "string" &&
    ["node", "edge", "group", "item", "note"].includes(globalThis.String(u["role"]));
/** One AST's catalog, walked once and kept for that AST (`catalog`). */
const catalogOf = /*#__PURE__*/ memoize((root) => {
    const collections = [];
    const sites = new Map();
    const seen = new Set();
    const walk = (ast, from, at, optional) => {
        const own = ast.annotations?.["diagram/ref"];
        if (isRefAnnotation(own)) {
            const id = `${from}\u0000${Array.join(at, "\u0000")}`;
            const to = typeof own.to === "string" ? [own.to] : own.to;
            const was = sites.get(id) ?? { from, at, to: [], end: undefined, parent: false, optional: false };
            sites.set(id, {
                from,
                at,
                to: Array.dedupe([...was.to, ...to]),
                end: was.end ?? own.end,
                parent: was.parent || own.parent === true,
                optional: was.optional || optional
            });
            return;
        }
        if (seen.has(ast))
            return;
        seen.add(ast);
        if (ast._tag === "Suspend")
            walk(ast.thunk(), from, at, optional);
        else if (ast._tag === "Union") {
            const hasUndef = Array.some(ast.types, (t) => t._tag === "Undefined");
            Array.forEach(ast.types, (t) => walk(t, from, at, optional || hasUndef));
        }
        else if (ast._tag === "Arrays") {
            Array.forEach([...ast.elements, ...ast.rest], (t) => walk(t, from, [...at, "*"], true));
        }
        else if (ast._tag === "Objects") {
            Array.forEach(ast.propertySignatures, (ps) => walk(ps.type, from, [...at, globalThis.String(ps.name)], optional || ps.type.context?.isOptional === true));
            Array.forEach(ast.indexSignatures, (is) => walk(is.type, from, [...at, "*"], true));
        }
        seen.delete(ast);
    };
    Keys.eachCollection(root, (key, arr, c) => {
        if (!isCollectionAnnotation(c) || Array.some(collections, (x) => x.key === key))
            return;
        collections.push({ key, id: c.id, role: c.role, label: c.label, order: c.order === true, value: c.value });
        for (const t of arr.rest)
            walk(t, key, [], false);
    });
    return { collections, refs: [...sites.values()] };
});
/**
 * Walks a Schema's AST (unions and suspended schemas included) once and returns its catalog. A field path has one
 * ref site however many union members name it, optional when any member's field is.
 */
export const catalog = (schema) => catalogOf(schema.ast);
/** A typed by-id optic on one part: the edit primitive for code. */
export const at = (diagram, collection, id) => {
    const colls = diagram.collections;
    const name = collection;
    // The model's field holds `ElementOf<M, K>` by its type: the test only rules out a field that is no array.
    const isElements = (u) => Array.isArray(u);
    const find = (model) => {
        const elements = model[collection];
        const i = Keys.indexOf(colls, model, name, id);
        return isElements(elements)
            ? Option.map(Array.get(elements, i), (element) => ({ elements, i, element }))
            : Option.none();
    };
    const missing = () => Result.fail(new SchemaIssue.InvalidValue({ message: `no ${name}/${id}` }));
    return Optic.makeOptional((model) => Option.match(find(model), { onNone: missing, onSome: (hit) => Result.succeed(hit.element) }), (element, model) => Option.match(find(model), {
        onNone: missing,
        onSome: (hit) => Result.succeed({ ...model, [collection]: hit.elements.with(hit.i, element) })
    }));
};
/**
 * Id-pointers. `toIdPointer` turns `/nodes/3/label` into `/nodes/review/label`; `fromIdPointer` goes back. Every
 * `at` in a problem and every path in a patch may use either form; ids win where a part has one.
 */
export const toIdPointer = (diagram) => (model, pointer) => {
    const parts = Keys.parsePointer(pointer);
    if (parts === undefined)
        return pointer;
    const [head = "", token, ...rest] = parts;
    if (token === undefined)
        return pointer;
    const keys = Option.match(Array.findFirst(diagram.collections, (c) => c.key === head), {
        onNone: () => [],
        onSome: (coll) => Keys.keysOf(Keys.elementsOf(model, head), coll)
    });
    const tok = Keys.isIndex(token) && !keys.includes(token) ? Keys.tokensOf(keys)[globalThis.Number(token)] : undefined;
    return tok === undefined ? pointer : Keys.pointer([head, tok, ...rest]);
};
export const fromIdPointer = (diagram) => (model, pointer) => Option.fromUndefinedOr(Keys.resolvePath(diagram.collections, model, pointer));
/** The part a pointer (either form) falls inside, if any. */
export const fromPointer = (diagram) => (model, pointer) => {
    const colls = diagram.collections;
    const resolved = Keys.resolvePath(colls, model, pointer);
    if (resolved === undefined)
        return Option.none();
    const [collection = "", slot] = Keys.tokens(resolved);
    const coll = Array.findFirst(colls, (c) => c.key === collection);
    if (slot === undefined || Option.isNone(coll) || !Keys.isIndex(slot))
        return Option.none();
    const keys = Keys.keysOf(Keys.elementsOf(model, collection), coll.value);
    return Option.map(Array.get(keys, globalThis.Number(slot)), (id) => ({ collection, id }));
};
/** The roles a scene's marks play (`Scene.Role`), which a selector's `role` names. */
// dprint-ignore: the declared grouping
export const MARK_ROLES = [
    "node", "edge", "label", "group", "lane", "axis", "grid", "series", "legend", "title", "note", "decoration", "handle"
];
const optFin = /*#__PURE__*/ Schema.optionalKey(Schema.Finite);
const rangeTest = /*#__PURE__*/ Schema.Union([
    /*#__PURE__*/ Schema.Struct({ from: Schema.Finite, to: optFin }),
    /*#__PURE__*/ Schema.Struct({ from: optFin, to: Schema.Finite })
]).check(
/*#__PURE__*/ Schema.makeFilter((r) => r.from !== undefined && r.to !== undefined && r.from > r.to ? "from must be at most to" : undefined));
export const Test = /*#__PURE__*/ Schema.Union([
    /*#__PURE__*/ Schema.Struct({ is: Schema.Json }),
    /*#__PURE__*/ Schema.Struct({ in: /*#__PURE__*/ Schema.Array(Schema.Json) }),
    rangeTest
]);
export const Select = /*#__PURE__*/ Schema.Struct({
    /** A diagram type's name, for looks shared across types. */
    type: /*#__PURE__*/ Schema.optionalKey(Schema.String),
    collection: /*#__PURE__*/ Schema.optionalKey(Schema.String),
    /** A mark role from the scene: node, edge, label, group, lane, axis, grid, series, legend, title... */
    role: /*#__PURE__*/ Schema.optionalKey(/*#__PURE__*/ Schema.Literals(MARK_ROLES)),
    ids: /*#__PURE__*/ Schema.optionalKey(/*#__PURE__*/ Schema.Array(Schema.String)),
    /** A class the model gives a part (Mermaid `classDef`, or a `class` field). */
    class: /*#__PURE__*/ Schema.optionalKey(Schema.String),
    /** Field tests on the part's model data; all must pass. */
    where: /*#__PURE__*/ Schema.optionalKey(/*#__PURE__*/ Schema.Record(Schema.String, Test))
}).annotate({ identifier: "Select" });
/** The parts a selector picks, in model order (`role` is ignored here; it narrows marks). */
export const select = (diagram) => (model, selector) => Keys.selectIn(model, diagram.collections, selector, diagram.name);
/**
 * Whether a selector picks one part: its diagram type, its collection, its key and its element (the model's own data,
 * which `class` and `where` test). `role` is ignored here; it narrows marks.
 */
export const picks = (selector, type, collection, key, element) => Keys.picks(selector, type, collection, key, element);
/** A collection's elements in a model, in order, each with its key as `Keying` gives it; none when the model has none. */
export const keyed = (model, keying) => {
    const elements = Keys.elementsOf(model, keying.key);
    return Array.zip(Keys.keysOf(elements, keying), elements);
};
/**
 * Each element's key as `keying` gives it: its id; else `from->to` when both ends are set (`from->to#2` for a repeat);
 * else `#index`. A drawing keys its parts with it, as the catalog does.
 */
export const keysOf = Keys.keysOf;
/**
 * Each element's token in an id-pointer, from the keys `keysOf` gives: its key where that names it (the first of
 * equal keys), else its index, `#`-prefixed while another part's id is that number.
 */
export const tokensOf = Keys.tokensOf;
/** A collection's elements in a model, in order; none when the model holds no such list. */
export const elementsOf = Keys.elementsOf;
/** The index of part `id` in `collection`, keyed as `keyings` key it; -1 when there is none. */
export const indexOf = Keys.indexOf;
/** A catalog's collections as plain code keys them: each one's id field and, for an edge, its two end fields. */
export const keyings = Keys.collsOf;
/** A JSON Pointer from its tokens, each escaped: `pointer(["nodes", "a/b", "label"])` is `/nodes/a~1b/label`. */
export const pointer = Keys.pointer;
/** A JSON Pointer's tokens, unescaped; none when it is no strict RFC 6901 pointer. */
export const tokens = (pointer) => Option.fromUndefinedOr(Keys.parsePointer(pointer));
/** The value at a path of keys and indexes; undefined where the path leaves the model. */
export const valueAt = Keys.valueAt;
