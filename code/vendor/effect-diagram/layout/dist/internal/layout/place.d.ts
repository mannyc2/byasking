/**
 * What flat engines and the composer share: rule targets as node indexes, sizes with `Size` rules, pins, `Order`
 * slots, cycle-free `groupTree`, `dirTransform`, `recallAxes`, and plain routes that honour `Port` sides.
 */
import * as Kernel from "@effect-diagram/doc/Kernel";
import { rounded, straight } from "./geom.js";
import type * as Layout from "./layoutTypes.js";
export { rounded, straight };
type Graph = Layout.Graph;
type Placed = Layout.Placed;
type Rule = Layout.Rule;
export type Pin = Extract<Rule, {
    readonly _tag: "Pin";
}>;
export type GroupRule = Extract<Rule, {
    readonly _tag: "Group";
}>;
/** A box as its centre and size: cx, cy, width, height. */
export type Box = readonly [number, number, number, number];
/** A point on a box's border and the direction a line leaves it by: x, y, dx, dy. */
export type End = readonly [number, number, number, number];
/** No points: the route of a line not drawn, and empty positions; never written to. */
export declare const NONE: Float64Array;
/** Plain typed-array read defaulting to 0. */
export declare const v: (a: ArrayLike<number>, i: number) => number;
/** `n` new empty lists, none when `n` is 0 (`Array.makeBy` makes at least one). */
export declare const lists: <A>(n: number) => Array<Array<A>>;
/** The indices `0` to `n - 1`, none when `n` is 0. */
export declare const indices: (n: number) => Array<number>;
/** Exhaustiveness helper for `_tag` switches (zero runtime overhead, no exceptions). */
export declare const absurd: (x: never) => never;
/** Flow axis flags for a layout direction. */
export declare const dirTransform: (dir: Layout.Direction) => {
    readonly tb: boolean;
    readonly sign: 1 | -1;
    readonly flip: boolean;
};
/** Appends `value` to `map.get(key)`, creating the bucket on first use. */
export declare const pushMap: <K, V>(map: Map<K, Array<V>>, key: K, value: V) => void;
/** Adds `dx` to every x and `dy` to every y of a flat array of points (`stride` 1 adds `dx` to every value). */
export declare const moveFlat: (a: Float64Array, dx: number, dy: number, stride?: number) => void;
/** A rule's target ids. The caller expanded selectors to ids already, so a selector here names only its `ids`. */
export declare const targetIds: (t: Layout.Targets) => ReadonlyArray<string>;
/** Node index by id. */
export declare const indexOf: (graph: Graph) => Map<string, number>;
/** A rule's targets as node indexes, in the rule's order; ids that name no node are left out. */
export declare const members: (t: Layout.Targets, index: ReadonlyMap<string, number>) => Array<number>;
/** Puts `t`'s members in the slots they hold in `seq`, in `t`'s order (an `Order` rule over a sequence). */
export declare const reorder: (seq: Array<number>, t: ReadonlyArray<number>) => void;
/** Node order with every `Order` rule applied. */
export declare const ordered: (graph: Graph, index: ReadonlyMap<string, number>) => Array<number>;
/** Cycle-broken group hierarchy, ancestor chains (innermost first, ending with `""`), and inherited directions. */
export declare const groupTree: (graph: Graph, nodeIx: ReadonlyMap<string, number>) => {
    groupIx: Map<string, number>;
    parentOf: Map<string, string>;
    groupRules: Map<string, {
        readonly group: string;
        readonly _tag: "Group";
        readonly engine?: string;
        readonly gap?: number;
        readonly direction?: "TB" | "BT" | "LR" | "RL";
    }>;
    containerOf: (id: string) => string;
    chainOf: (id: string) => ReadonlyArray<string>;
    directionOf: (g: string) => Layout.Direction;
};
/** Propagates known coordinate seeds to unknown nodes over undirected index pairs via neighbor averaging. */
export declare const recallAxes: (n: number, pairs: ReadonlyArray<readonly [number, number]>, known: (u: number) => boolean, axes: ReadonlyArray<Float64Array>, rounds?: number) => void;
/** Clamps a size into SVG-safe `0..65,536` px. */
export declare const clampSize: (n: number) => number;
/** A `Size` rule. */
export type SizeRule = Extract<Rule, {
    readonly _tag: "Size";
}>;
/** A part's width and height. */
export interface Size {
    readonly width: number;
    readonly height: number;
}
/**
 * A part's size after one `Size` rule: the one precedence the engines and `Track.solve` share. `width` sets the width,
 * then `minWidth` raises it to at least that; `height` sets the height, and only a rule without one makes it from the
 * width by `aspect` (width over height, above 0): an explicit height wins over an aspect. Rules apply in turn, so a
 * later rule wins over an earlier one; a value that is not finite is as absent; each size is kept within 0..65,536 px.
 */
export declare const resize: (rule: SizeRule, size: Size) => Size;
/** Each node's size with `Size` rules applied in turn (`resize`), each kept within 0..65,536 px. */
export declare const sizes: (graph: Graph, index: ReadonlyMap<string, number>) => {
    w: Float64Array;
    h: Float64Array;
};
/** Each part's pin, the last rule winning. */
export declare const pinsOf: (graph: Graph) => Map<string, Pin>;
/** The middle of the side of a box that faces `(tx, ty)`, and the way out of it. */
export declare const facing: (cx: number, cy: number, w: number, h: number, tx: number, ty: number) => End;
/** A curve from end to end, leaving and entering square to their sides. */
export declare const link: (a: End, b: End) => Float64Array;
/** A port side as a unit vector: flow-relative sides turn with the direction, fixed sides do not. */
export declare const sideVector: (side: Layout.Side, dir: Layout.Direction) => readonly [number, number];
/** Where a line end leaves a box: its `Port` side when asked, else the side facing `(ox, oy)`. */
export declare const portEnd: (cx: number, cy: number, w: number, h: number, ox: number, oy: number, side: Layout.Side | undefined, dir: Layout.Direction) => End;
/** Each line end's side from `Port` rules, keyed `line \0 from|to`. */
export declare const portSides: (graph: Graph) => Map<string, Layout.Side>;
/** Curves between placed boxes, leaving by the facing sides or the ports asked for. */
export declare const routeAll: (graph: Graph, index: ReadonlyMap<string, number>, x: Float64Array, y: Float64Array, w: Float64Array, h: Float64Array, keep?: (k: number) => boolean, dirOf?: (i: number) => Layout.Direction) => Array<Float64Array>;
/** The placement with every line an engine left unrouted given a curve between facing sides (or its ports). */
export declare const withRoutes: (graph: Graph, placed: Placed) => Placed;
/** `Align` rules a placement misses: its parts' centres, or their starts or ends (`at`), apart. */
export declare const misaligned: (graph: Graph, index: ReadonlyMap<string, number>, x: Float64Array, y: Float64Array, size: {
    readonly w: Float64Array;
    readonly h: Float64Array;
}) => Array<Rule>;
/** A flat engine's placement from its centres: the extent, and routes between the boxes. */
export declare const finishPlaced: (graph: Graph, index: ReadonlyMap<string, number>, x: Float64Array, y: Float64Array, size: {
    readonly w: Float64Array;
    readonly h: Float64Array;
}, unmet: Array<Rule>) => Placed;
/** An engine that places in one step. */
export declare const once: (graph: Graph, place: () => Placed) => Kernel.Run<Placed>;
/** Adjacency lists by node index, skipping self loops; undirected by default. */
export declare const adjOf: (graph: Graph, index: ReadonlyMap<string, number>, undirected?: boolean) => Array<Array<number>>;
/** Shifts centres `p` (with extents `ext`) so the least edge sits at 0; returns the resulting span. */
export declare const shiftToOrigin: (p: Float64Array, ext: Float64Array) => number;
/** Nothing to place: no positions, an empty route per line. */
export declare const empty: (graph: Graph) => Placed;
