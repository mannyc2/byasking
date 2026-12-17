/**
 * Parts as text, each form with one reader and one writer, so every package names parts alike:
 *
 * - a part key, `collection/id` (`nodes/review`): the collection holds no `/`, the id may (`files/a/b`);
 * - a mark id, a part key and the roles of the marks a part draws beside its main one (`nodes/review#label`);
 * - an id-pointer, an RFC 6901 JSON Pointer whose element tokens may be ids (`/nodes/review/label`);
 * - an index token, `0` or digits without a leading zero: the one test every pointer reader shares.
 *
 * And the catalog's types, as `Part.catalog` walks them from a Schema, with its references read by part: those a
 * collection's parts hold (`refsFrom`), those in one field of a part (`fieldRefs`), what holds a part (`parentRef`),
 * and the part a reference's value names (`resolveRef`).
 */
import * as Array from "effect/Array";
import { pipe } from "effect/Function";
import * as JsonPointer from "effect/JsonPointer";
import * as Number from "effect/Number";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import * as SchemaGetter from "effect/SchemaGetter";
import * as String from "effect/String";
const INDEX = /^(?:0|[1-9]\d*)$/;
/** Strict RFC 6901 array index token: `"0"` or positive digits without leading zeros (never `"01"`). */
export const isIndex = (token) => INDEX.test(token);
/** Strict RFC 6901 JSON Pointer syntax: `""` or leading `/`, with `~` only as `~0` or `~1`. */
export const isPointer = (s) => s === "" || (String.startsWith(s, "/") && !/~(?![01])/.test(s));
/** A token as pointer text: `~` as `~0`, `/` as `~1`. Most tokens hold neither and come back as they are. */
export const escape = (token) => /[~/]/.test(token) ? JsonPointer.escapeToken(token) : token;
const unescapeToken = (token) => /~/.test(token) ? JsonPointer.unescapeToken(token) : token;
/** Unescapes a strict RFC 6901 JSON Pointer, or `undefined` when malformed. */
export const parsePointer = (pointer) => {
    if (!isPointer(pointer))
        return undefined;
    return pointer === "" ? [] : Array.map(String.split(String.slice(pointer, 1), "/"), unescapeToken);
};
/** A JSON Pointer from its tokens, each escaped: `pointer(["nodes", "a/b", "label"])` is `/nodes/a~1b/label`. */
export const pointer = (tokens) => Array.join(Array.map(tokens, (t) => "/" + escape(globalThis.String(t))), "");
/** A part's key, `collection/id`; also the id of the part's main mark (`nodes/review`, `nodes/review#label`). */
export const key = (ref) => `${ref.collection}/${ref.id}`;
/** A part key's or mark id's collection: the text before its first `/`, when there is some. */
const slashOf = (text) => Option.filter(String.indexOf(text, "/"), Number.isGreaterThan(0));
const splitKey = (text, slash) => ({
    collection: String.slice(text, 0, slash),
    id: String.slice(text, slash + 1)
});
/** A part key read back strictly: the id is all after the first `/`, roles and all. */
const fromKeyStrict = (text) => Option.map(slashOf(text), (slash) => splitKey(text, slash));
/** A role as a mark id writes it: a lowercase word (`label`, `head0`, `bit-1`) or a dotted number path (`0.1.2`). */
const ROLE = /^(?:[a-z][a-z0-9-]*|\d+(?:\.\d+)+)$/;
/**
 * The trailing roles of a mark id's part text. Never a bare `#` (`C#`), an edge arrow (`C#->Go`), a leading index key
 * (`#1`) or a repeated edge's number (`a->b#2`): those are part of the key.
 */
const ROLES = /(?!^)(?:#(?:[a-z][a-z0-9-]*|\d+(?:\.\d+)+))+$/;
/** A mark id: the part's key, then each role after a `#`. */
export const markId = (ref, ...roles) => key(ref) + Array.join(Array.map(roles, (role) => `#${role}`), "");
/** A part key or mark id read back: its part and its roles; none without a collection before a `/`. */
export const parseMarkId = (text) => Option.map(slashOf(text), (slash) => {
    const part = splitKey(text, slash);
    const suffix = Option.getOrElse(Option.map(String.match(part.id, ROLES), (m) => m[0]), () => "");
    return {
        collection: part.collection,
        id: String.slice(part.id, 0, part.id.length - suffix.length),
        roles: suffix === "" ? [] : String.split(String.slice(suffix, 1), "#")
    };
});
/** Parses a key or a mark id back into a part, dropping the mark's roles. */
export const fromKey = (text) => Option.map(parseMarkId(text), (m) => ({ collection: m.collection, id: m.id }));
const isCollection = (s) => s !== "" && !String.includes("/")(s);
const RefSchema = /*#__PURE__*/ Schema.Struct({ collection: Schema.String, id: Schema.String }).check(
/*#__PURE__*/ Schema.makeFilter((r) => isCollection(r.collection) ? undefined : "expected a collection with no /"));
const KeyText = /*#__PURE__*/ Schema.String.check(
/*#__PURE__*/ Schema.makeFilter((s) => Option.isSome(slashOf(s)) ? undefined : "expected collection/id"));
/** `collection/id` as its part; a part as its key. The id is all after the first `/`. */
export const PartKeyFromString = /*#__PURE__*/ KeyText.pipe(
/*#__PURE__*/ Schema.decodeTo(RefSchema, {
    decode: /*#__PURE__*/ SchemaGetter.transform((s) => Option.getOrElse(fromKeyStrict(s), () => ({ collection: "", id: s }))),
    encode: /*#__PURE__*/ SchemaGetter.transform(key)
}));
const MarkIdSchema = /*#__PURE__*/ Schema.Struct({
    collection: Schema.String,
    id: Schema.String,
    roles: /*#__PURE__*/ Schema.Array(Schema.String)
}).check(
/*#__PURE__*/ Schema.makeFilter((m) => !isCollection(m.collection)
    ? "expected a collection with no /"
    : !Array.every(m.roles, (r) => ROLE.test(r))
        ? "expected roles of lowercase words or dotted numbers"
        : ROLES.test(m.id)
            ? "expected an id that ends in no role"
            : undefined));
/** A mark id as its part and roles (`nodes/review#label`); a part and roles as their mark id. */
export const MarkIdFromString = /*#__PURE__*/ KeyText.pipe(
/*#__PURE__*/ Schema.decodeTo(MarkIdSchema, {
    decode: /*#__PURE__*/ SchemaGetter.transform((s) => Option.getOrElse(parseMarkId(s), () => ({ collection: "", id: s, roles: [] }))),
    encode: /*#__PURE__*/ SchemaGetter.transform((m) => markId(m, ...m.roles))
}));
/** An id-pointer as its unescaped tokens (`/nodes/a~1b/label` is `nodes`, `a/b`, `label`); tokens as their pointer. */
export const IdPointerFromString = /*#__PURE__*/ Schema.String.check(
/*#__PURE__*/ Schema.makeFilter((s) => isPointer(s) ? undefined : "expected an RFC 6901 JSON Pointer")).pipe(
/*#__PURE__*/ Schema.decodeTo(/*#__PURE__*/ Schema.Array(Schema.String), {
    decode: /*#__PURE__*/ SchemaGetter.transform((s) => parsePointer(s) ?? []),
    encode: /*#__PURE__*/ SchemaGetter.transform((tokens) => pointer(tokens))
}));
/** The references the parts of `collection` hold, in catalog order. */
export const refsFrom = (catalog, collection) => Array.filter(catalog.refs, (r) => r.from === collection);
/** The references the parts of `collection` hold in one field of their own, each with its field, in catalog order. */
export const fieldRefs = (catalog, collection) => Array.flatMap(refsFrom(catalog, collection), (r) => {
    const field = r.at[0];
    return r.at.length === 1 && field !== undefined ? [{ ...r, field }] : [];
});
/** The containment references (`Part.ref(to, { parent: true })`) the parts of `collection` hold in a field. */
export const parentRefs = (catalog, collection) => Array.filter(fieldRefs(catalog, collection), (r) => r.parent);
/**
 * What says which part holds a part of `collection`: its first containment reference in a field, or with `within`,
 * the first that may name a part of `within` (a sequence's step held by a block among its own steps).
 */
export const parentRef = (catalog, collection, within) => Array.findFirst(parentRefs(catalog, collection), (r) => within === undefined || Array.contains(r.to, within));
/** The part a reference's value names: the id in the first collection the reference may name that `holds` it. */
export const resolveRef = (site, id, holds) => pipe(site.to, Array.map((collection) => ({ collection, id })), Array.findFirst(holds));
