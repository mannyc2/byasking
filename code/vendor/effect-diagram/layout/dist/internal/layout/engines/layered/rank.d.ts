import * as G from "../../graphOps.js";
import type * as Layout from "../../layoutTypes.js";
import * as P from "../../place.js";
type Rule = Layout.Rule;
/** A rule and the node indices it addresses. */
export type Targeted = {
    readonly rule: Rule;
    readonly t: ReadonlyArray<number>;
};
/** Longest-path ranks tightened toward edges; honours Rank same/first/last and Align/Order along flow. */
export declare const ranks: (g: Layout.Graph, index: ReadonlyMap<string, number>, dag: G.Dag, unit: number, tb: boolean) => {
    rank: Int32Array<ArrayBuffer>;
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
};
/** Every edge as a chain of nodes one rank apart (dummies between), a label riding the middle one. */
export declare const chains: (g: Layout.Graph, dag: G.Dag, rank: Int32Array, size: ReturnType<typeof P.sizes>, tb: boolean) => {
    N: number;
    W: Float64Array<ArrayBuffer>;
    H: Float64Array<ArrayBuffer>;
    rank: Int32Array<ArrayBuffer>;
    chainStart: Int32Array<ArrayBuffer>;
    chain: Int32Array<ArrayBuffer>;
    labelAt: Int32Array<ArrayBuffer>;
    upStart: Int32Array<ArrayBufferLike>;
    up: Int32Array<ArrayBufferLike>;
    downStart: Int32Array<ArrayBufferLike>;
    down: Int32Array<ArrayBufferLike>;
};
export {};
