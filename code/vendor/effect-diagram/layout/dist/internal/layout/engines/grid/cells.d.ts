import type * as Layout from "../../layoutTypes.js";
import * as P from "../../place.js";
type Vec = readonly [number, number];
type Link = readonly [a: number, b: number, sa: Vec, sb: Vec, ia: number, ib: number];
/** Parts (0..N-1) and groups (N..N+G-1) as items in containers (the groups, then the top, G), and their links. */
export declare const treeOf: (graph: Layout.Graph, index: ReadonlyMap<string, number>) => {
    N: number;
    G: number;
    up: Int32Array<ArrayBuffer>;
    depth: Int32Array<ArrayBuffer>;
    kids: number[][];
    links: Link[];
    hints: number[][];
    lines: number[][];
    directionOf: (c: number) => Layout.Direction;
};
/** Parts and groups as items in their containers, and the links between them. */
export type Tree = ReturnType<typeof treeOf>;
/** Each item's cell in its container, and each group's size in cells: containers innermost first. */
export declare const cellsOf: (t: Tree) => {
    x: Int32Array<ArrayBufferLike>;
    y: Int32Array<ArrayBufferLike>;
    w: Int32Array<ArrayBufferLike>;
    h: Int32Array<ArrayBufferLike>;
    inward: number[];
};
/** Pins moved to their cells, then the columns' and rows' widths, gaps, paddings and group insets. */
export declare const layoutTracks: (graph: Layout.Graph, index: ReadonlyMap<string, number>, t: Tree, size: ReturnType<typeof P.sizes>, spacing: Layout.Spacing, cells: ReturnType<typeof cellsOf>) => {
    unmet: ({
        readonly group: string;
        readonly _tag: "Group";
        readonly engine?: string;
        readonly gap?: number;
        readonly direction?: "TB" | "BT" | "LR" | "RL";
    } | {
        readonly _tag: "Pin";
        readonly part: string;
        readonly form?: string;
        readonly x?: number;
        readonly y?: number;
    } | {
        readonly _tag: "Order";
        readonly targets: Layout.Targets;
        readonly axis?: "flow" | "across";
        readonly by?: string;
    } | {
        readonly _tag: "Rank";
        readonly targets: Layout.Targets;
        readonly rank: "first" | "same" | "last";
    } | {
        readonly axis: "x" | "y";
        readonly _tag: "Align";
        readonly targets: Layout.Targets;
        readonly at?: "end" | "center" | "start";
    } | {
        readonly _tag: "Distribute";
        readonly targets: Layout.Targets;
        readonly axis: "x" | "y";
    } | {
        readonly _tag: "Nudge";
        readonly targets: Layout.Targets;
        readonly dx?: number;
        readonly dy?: number;
    } | {
        readonly _tag: "Gap";
        readonly from: string;
        readonly to: string;
        readonly axis: "x" | "y";
        readonly min: number;
    } | {
        readonly _tag: "Near";
        readonly targets: Layout.Targets;
        readonly gap?: number;
    } | {
        readonly _tag: "Port";
        readonly end: "from" | "to" | "both";
        readonly lines: Layout.Targets;
        readonly side: "end" | "left" | "right" | "start" | "bottom" | "top" | "before" | "after";
        readonly order?: number;
    } | {
        readonly _tag: "Size";
        readonly targets: Layout.Targets;
        readonly width?: number;
        readonly height?: number;
        readonly minWidth?: number;
        readonly aspect?: number;
    })[];
    turn: number;
    cOf: (i: number) => number;
    rOf: (i: number) => number;
    span: (g: number) => readonly [number, number, number, number];
    X: Float64Array<ArrayBuffer>;
    Y: Float64Array<ArrayBuffer>;
    colW: Float64Array<ArrayBuffer>;
    rowH: Float64Array<ArrayBuffer>;
    pad: readonly [Float64Array<ArrayBuffer>, Float64Array<ArrayBuffer>, Float64Array<ArrayBuffer>, Float64Array<ArrayBuffer>];
    ins: readonly [Float64Array<ArrayBuffer>, Float64Array<ArrayBuffer>, Float64Array<ArrayBuffer>, Float64Array<ArrayBuffer>];
};
export {};
