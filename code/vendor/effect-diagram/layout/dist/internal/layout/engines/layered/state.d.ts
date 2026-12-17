import type * as Layout from "../../layoutTypes.js";
import { type Targeted } from "./rank.js";
/** An entry of an index array, 0 past its end. */
export declare const vi: (a: Int32Array, i: number) => number;
/** An entry of a coordinate array, 0 past its end. */
export declare const vf: (a: Float64Array, i: number) => number;
export declare const setup: (g: Layout.Graph, s: Layout.Spacing) => {
    phase: number;
    sweep: number;
    bestCross: number;
    stale: number;
    pass: number;
    g: Layout.Graph;
    s: Layout.Spacing;
    dir: "TB" | "BT" | "LR" | "RL";
    half: boolean;
    n: number;
    rev: Uint8Array<ArrayBufferLike>;
    layers: number[][];
    pos: Int32Array<ArrayBuffer>;
    best: number[][];
    x: Float64Array<ArrayBuffer>;
    y: Float64Array<ArrayBuffer>;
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
    index: Map<string, number>;
    anchor: Float64Array<ArrayBuffer>;
    scratch: {
        bary: Float64Array<ArrayBuffer>;
        want: Float64Array<ArrayBuffer>;
        weight: Float64Array<ArrayBuffer>;
        bw: Float64Array<ArrayBuffer>;
        bs: Float64Array<ArrayBuffer>;
        bn: Int32Array<ArrayBuffer>;
        tree: Int32Array<ArrayBuffer>;
        ends: Int32Array<ArrayBuffer>;
    };
    pinU: Float64Array<ArrayBuffer>;
    pinV: Float64Array<ArrayBuffer>;
    orderAcross: Targeted[];
    prevU: Float64Array<ArrayBuffer>;
    recall: number;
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
/** A layered run's state. */
export type State = ReturnType<typeof setup>;
