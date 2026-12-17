import type * as Scene from "../scene/sceneTypes.js";
import { type Laid } from "./laid.js";
import { type AlignAxis, type AlignOptions, type AnchorExpr, type DistributeOptions, type PreparedVisual, type Ref, type Relation, type SurroundOptions } from "./visualTypes.js";
/** Whether a value is a ref. */
export declare const isRef: (u: unknown) => u is Ref;
/** A ref binding `name`, with an optional box of the prepared visual to use for it. */
export declare const ref: (name: string, options?: {
    readonly select?: ((prepared: PreparedVisual) => Scene.Box) | undefined;
}) => Ref;
/** The point between two anchors at `t` (0 at `a`, 1 at `b`). */
export declare const lerp: (a: AnchorExpr, b: AnchorExpr, t: number) => AnchorExpr;
/** TikZ's `-|`: across from `a` to `b`'s x, keeping `a`'s y. */
export declare const hv: (a: AnchorExpr, b: AnchorExpr) => AnchorExpr;
/** TikZ's `|-`: keeping `a`'s x, at `b`'s y. */
export declare const vh: (a: AnchorExpr, b: AnchorExpr) => AnchorExpr;
/** An anchor moved by `dx`, `dy`. */
export declare const offset: (base: AnchorExpr, dx: number, dy: number) => AnchorExpr;
/** Whether a value is a relation. */
export declare const isRelation: (u: unknown) => u is Relation;
/** An align relation's data. */
export interface Align extends Relation {
    readonly _tag: "Align";
    readonly axis: AlignAxis;
    readonly refs: ReadonlyArray<Ref>;
    readonly guide: "first" | "min" | "max" | "mean";
}
/** A distribute relation's data. */
export interface Distribute extends Relation {
    readonly _tag: "Distribute";
    readonly axis: "horizontal" | "vertical";
    readonly refs: ReadonlyArray<Ref>;
    readonly spacing: number | "even";
}
/** A surround relation's data. */
export interface Surround extends Relation {
    readonly _tag: "Surround";
    readonly refs: ReadonlyArray<Ref>;
    readonly options: SurroundOptions;
}
/** Any relation this package makes. */
type AnyRelation = Align | Distribute | Surround;
/** Whether a relation is one of the kinds this module makes. */
export declare const isAnyRelation: (r: Relation) => r is AnyRelation;
/**
 * Refs aligned on an axis: to the first (each other ref's axis is claimed), or to the least, greatest or mean value
 * among them (every ref's is claimed).
 */
export declare const align: (axis: AlignAxis, refs: ReadonlyArray<Ref>, options?: AlignOptions) => Relation;
/**
 * Refs spaced along an axis in the order given: the first stays and each next one starts `spacing` after the one
 * before; with `"even"` the first and last stay and those between get equal gaps.
 */
export declare const distribute: (axis: "horizontal" | "vertical", refs: ReadonlyArray<Ref>, options: DistributeOptions) => Relation;
/** A frame drawn around refs, with padding and a label: it moves none of them, so it claims nothing of theirs. */
export declare const surround: (refs: ReadonlyArray<Ref>, options?: SurroundOptions) => Relation;
/** The nodes of a subtree by name, as seen from `from`: sealed subtrees that do not hold it are closed. */
export type Index = ReadonlyMap<string, ReadonlyArray<Laid>>;
/**
 * Indexes a subtree's names (its root's own left out when `withRoot` is false), as seen from `from` (from outside the
 * subtree when none). A sealed node shows its own names and closes over the rest unless it holds `from`: the subtree's
 * root too, so a localized visual prepared on its own shows nothing inside it.
 */
export declare const index: (root: Laid, from: Laid | undefined, withRoot: boolean) => Index;
/** The node a name names from inside a prefix, if exactly one. */
export declare const find: (idx: Index, prefix: string, name: string) => Laid | "ambiguous" | undefined;
/** The node a ref names, or `Unresolved`. */
export declare const resolve: (idx: Index, prefix: string, name: string, owner: string) => Laid;
/** What to call a node in a diagnostic. */
export declare const call: (l: Laid) => string;
export {};
