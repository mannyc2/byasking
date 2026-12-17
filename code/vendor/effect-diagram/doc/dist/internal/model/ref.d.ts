import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
/** What the parts of a collection are. It drives the graph view, the line form and the `network` drawing. */
export type Role = "node" | "edge" | "group" | "item" | "note";
/** Numeric field(s) a value drag varies: a field (`"value"`), a `/`-path (`"values/0"`), or a 2D pair (`["x", "y"]`). */
export type ValueField = string | readonly [string, string];
/** One collection in a catalog. */
export interface Collection {
    readonly key: string;
    readonly id: string;
    readonly role: Role;
    readonly label: string | undefined;
    readonly order: boolean;
    readonly value: ValueField | undefined;
}
/**
 * One place where a part names another; `at` is a path inside an element of `from` (`"*"` for every element). A list
 * of ids whose element is a `ref` (`after: ["a", "b"]`) is a site at `[...at, "*"]`, checked entry by entry; its fix
 * never offers the part itself.
 */
export interface RefSite {
    readonly from: string;
    readonly at: ReadonlyArray<string>;
    readonly to: ReadonlyArray<string>;
    readonly end: "from" | "to" | undefined;
    readonly parent: boolean;
    /** The field may be left out: a deep remove unsets it rather than removing the part that holds it. */
    readonly optional: boolean;
}
/** The parts and references a model Schema declares. */
export interface Catalog {
    readonly collections: ReadonlyArray<Collection>;
    readonly refs: ReadonlyArray<RefSite>;
}
/**
 * A collection as plain code keys its parts, with no Schema: its field, its id field (default `"id"`, as `collection`
 * has it) and an edge's two end fields. A part's key is its id; else `from->to` (`#2` for a repeat); else `#index`.
 */
export interface Keying {
    readonly key: string;
    readonly id?: string | undefined;
    readonly ends?: readonly [from: string, to: string] | undefined;
}
/** One part: a collection key and an id. */
export interface Ref {
    readonly collection: string;
    readonly id: string;
}
/** Strict RFC 6901 array index token: `"0"` or positive digits without leading zeros (never `"01"`). */
export declare const isIndex: (token: string) => boolean;
/** Strict RFC 6901 JSON Pointer syntax: `""` or leading `/`, with `~` only as `~0` or `~1`. */
export declare const isPointer: (s: string) => boolean;
/** A token as pointer text: `~` as `~0`, `/` as `~1`. Most tokens hold neither and come back as they are. */
export declare const escape: (token: string) => string;
/** Unescapes a strict RFC 6901 JSON Pointer, or `undefined` when malformed. */
export declare const parsePointer: (pointer: string) => Array<string> | undefined;
/** A JSON Pointer from its tokens, each escaped: `pointer(["nodes", "a/b", "label"])` is `/nodes/a~1b/label`. */
export declare const pointer: (tokens: ReadonlyArray<string | number>) => string;
/** A part's key, `collection/id`; also the id of the part's main mark (`nodes/review`, `nodes/review#label`). */
export declare const key: (ref: Ref) => string;
/**
 * A part's mark beside its main one: the part and the roles after its key, each after a `#` (`nodes/review#label`,
 * `edges/a->b#head0`, `nodes/n#0.1.2`). A part's main mark has none.
 */
export interface MarkId extends Ref {
    readonly roles: ReadonlyArray<string>;
}
/** A mark id: the part's key, then each role after a `#`. */
export declare const markId: (ref: Ref, ...roles: ReadonlyArray<string>) => string;
/** A part key or mark id read back: its part and its roles; none without a collection before a `/`. */
export declare const parseMarkId: (text: string) => Option.Option<MarkId>;
/** Parses a key or a mark id back into a part, dropping the mark's roles. */
export declare const fromKey: (text: string) => Option.Option<Ref>;
/** `collection/id` as its part; a part as its key. The id is all after the first `/`. */
export declare const PartKeyFromString: Schema.Codec<Ref, string>;
/** A mark id as its part and roles (`nodes/review#label`); a part and roles as their mark id. */
export declare const MarkIdFromString: Schema.Codec<MarkId, string>;
/** An id-pointer as its unescaped tokens (`/nodes/a~1b/label` is `nodes`, `a/b`, `label`); tokens as their pointer. */
export declare const IdPointerFromString: Schema.Codec<ReadonlyArray<string>, string>;
/** A reference a part holds in one field of its own (`at` one long), with that field. */
export interface FieldRef extends RefSite {
    readonly field: string;
}
/** The references the parts of `collection` hold, in catalog order. */
export declare const refsFrom: (catalog: Catalog, collection: string) => ReadonlyArray<RefSite>;
/** The references the parts of `collection` hold in one field of their own, each with its field, in catalog order. */
export declare const fieldRefs: (catalog: Catalog, collection: string) => ReadonlyArray<FieldRef>;
/** The containment references (`Part.ref(to, { parent: true })`) the parts of `collection` hold in a field. */
export declare const parentRefs: (catalog: Catalog, collection: string) => ReadonlyArray<FieldRef>;
/**
 * What says which part holds a part of `collection`: its first containment reference in a field, or with `within`,
 * the first that may name a part of `within` (a sequence's step held by a block among its own steps).
 */
export declare const parentRef: (catalog: Catalog, collection: string, within?: string) => Option.Option<FieldRef>;
/** The part a reference's value names: the id in the first collection the reference may name that `holds` it. */
export declare const resolveRef: (site: RefSite, id: string, holds: (part: Ref) => boolean) => Option.Option<Ref>;
