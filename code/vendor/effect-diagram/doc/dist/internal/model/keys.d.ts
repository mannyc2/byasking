import * as Option from "effect/Option";
import * as Order from "effect/Order";
import type * as Schema from "effect/Schema";
import type * as SchemaAST from "effect/SchemaAST";
import type { Catalog, Keying, RefSite } from "./ref.js";
export { escape, isIndex, isPointer, parsePointer, pointer } from "./ref.js";
export type { Catalog, Collection, Keying, RefSite, Role, ValueField } from "./ref.js";
/** Plain error text from an unknown thrown value. */
export declare const errorMessage: (u: unknown) => string;
/** A collection as plain code needs it: its key, its id field, and an edge's two end fields when it has both. */
export interface Coll extends Keying {
    readonly id: string;
}
export type Rec = {
    readonly [key: string]: unknown;
};
type Colls = ReadonlyArray<Coll>;
type PropPath = ReadonlyArray<PropertyKey>;
/** A path inside an element or a document: keys and array indexes. */
export type Path = ReadonlyArray<string | number>;
/** Plain or null-prototype object (excludes arrays, Map, Set, Date, RegExp and class instances). */
export declare const isRec: (u: unknown) => u is Rec;
export declare const isStrings: (u: unknown) => u is ReadonlyArray<string>;
/** A finite, acyclic JSON value as JsonPatch takes it; an object's undefined values count as absent keys. */
export declare const isJson: (u: unknown) => u is Schema.Json;
/** A value for a patch: itself when it is JSON, null for nothing, else its text (a bigint literal). */
export declare const toJson: (u: unknown) => Schema.Json;
/** Walks a Schema AST's top-level `diagram/collection` arrays (through `Suspend` and `Union`, incl. `Schema.optional`). */
export declare const eachCollection: (ast: SchemaAST.AST, visit: (key: string, array: SchemaAST.Arrays, ann: unknown) => void) => void;
/** A catalog's collections with their end fields: the `end: "from"` and `end: "to"` sites on an element's own fields. */
export declare const collsOf: (catalog: Catalog) => Colls;
/** Each element's key: its id; else `from->to` when both ends are set (`#2` for a repeat); else `#index`. */
export declare const keysOf: (elements: ReadonlyArray<unknown>, coll: Keying) => Array<string>;
/** The id field of collection `key`, when the model has that collection. */
export declare const idField: (colls: ReadonlyArray<Coll>, key: string) => Option.Option<string>;
export declare const tokens: (pointer: string) => Array<string>;
/**
 * Every element's token in a pointer: its key where that names it (the first of equal keys), else its index —
 * prefixed with `#` when another part's id is that number, so numeric ids cannot hijack index-fallback pointers.
 */
export declare const tokensOf: (keys: ReadonlyArray<string>) => Array<string | number>;
/**
 * An index path as the pointer that names the same place in `doc`: a collection element's index becomes its token,
 * and an `add` at the end becomes `-`. Patches written this way survive ids that are numbers, and problems point
 * this way. `memo` keeps each collection's tokens across calls on one document.
 */
export declare const tokenPath: (colls: Colls, doc: unknown, path: PropPath, add?: boolean, memo?: Map<unknown, Path>) => string;
/**
 * The index path of an id-pointer against `doc`. Ids win: a token that is a part's key is that part, a strict RFC 6901
 * index, `#index` (collision-safe fallback), or `-` that is no key is an index. Invalid pointers or missing parts give
 * `undefined`.
 */
export declare const resolvePath: (colls: Colls, doc: unknown, path: string) => string | undefined;
/** The value at a path, undefined when the path leaves the document. */
export declare const valueAt: (doc: unknown, path: PropPath) => unknown;
/** A collection's elements in a document, or none. */
export declare const elementsOf: (doc: unknown, key: string) => ReadonlyArray<unknown>;
/** The index of part `id` in collection `key`, -1 when there is none. */
export declare const indexOf: (colls: ReadonlyArray<Keying>, doc: unknown, key: string, id: string) => number;
/** Every value at the catalog's reference sites: the site, the element and its index, the path in it, the value. */
export declare const references: (refs: ReadonlyArray<RefSite>, doc: unknown) => {
    site: RefSite;
    e: unknown;
    i: number;
    path: Path;
    v: unknown;
}[];
/**
 * Orders index paths so that removing them in turn never moves one still to come: later and deeper first. It is a
 * total order (keys compare as text), so a sort over several collections stays correct.
 */
export declare const descending: Order.Order<Path>;
/** Deep equality over plain records, arrays, Map, Set, Date and RegExp; guards cycles and treats undefined as absent. */
export declare const same: (a: unknown, b: unknown) => boolean;
/** The selector shape `Part.Select` decodes to, as plain data. */
export interface Selector {
    readonly type?: string | undefined;
    readonly collection?: string | undefined;
    readonly role?: string | undefined;
    readonly ids?: ReadonlyArray<string> | undefined;
    readonly class?: string | undefined;
    readonly where?: {
        readonly [field: string]: Test;
    } | undefined;
}
type Test = {
    readonly is: unknown;
} | {
    readonly in: ReadonlyArray<unknown>;
} | {
    readonly from?: number | undefined;
    readonly to?: number | undefined;
};
/** Whether a selector picks one element (`role` narrows marks, not parts, so it is ignored here). */
export declare const picks: (selector: Selector, type: string, collection: string, key: string, element: unknown) => boolean;
/** The parts a selector picks in a model, in model order. */
export declare const selectIn: (model: unknown, colls: ReadonlyArray<Coll>, selector: Selector, type: string) => {
    collection: string;
    id: string;
}[];
/**
 * Edit distance, for "the nearest id" in fixes: insertions, deletions, substitutions and swaps of two neighbours, one
 * edit each (optimal string alignment, as rustc's suggestions count). Exits early past `cap`.
 */
export declare const distance: (a: string, b: string, cap?: number) => number;
/** The nearest candidate by edit distance, ties to the first; `avoid` loses ties; undefined when none within `cap`. */
export declare const nearest: (to: string, candidates: Iterable<string>, avoid?: string, cap?: number) => string | undefined;
/**
 * The candidate nearest `name` within `most` edits, by default its reach (a third of its length, at least one, and
 * fewer than its letters, so none for a one-letter name): a far name is a guess, not a fix. Ties go to the first
 * candidate, and `avoid` loses them.
 */
export declare const suggest: (name: string, candidates: Iterable<string>, options?: {
    readonly avoid?: string | undefined;
    readonly most?: number | undefined;
}) => Option.Option<string>;
