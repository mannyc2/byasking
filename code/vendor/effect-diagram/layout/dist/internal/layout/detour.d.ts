import * as G from "./geom.js";
import type * as Layout from "./layoutTypes.js";
import * as P from "./place.js";
export interface DetourCtx {
    readonly graph: Layout.Graph;
    readonly edgeGap: number;
    readonly nodeIx: ReadonlyMap<string, number>;
    readonly groupIx: ReadonlyMap<string, number>;
    readonly levelOfEdge: ReadonlyArray<string | undefined>;
    readonly chainOf: (id: string) => ReadonlyArray<string>;
    readonly repAt: (id: string, level: string) => string | undefined;
    readonly directionOf: (g: string) => Layout.Direction;
}
export interface DetourOut {
    readonly X: Float64Array;
    readonly Y: Float64Array;
    readonly G: Float64Array;
    readonly routes: Array<Float64Array>;
    readonly labels: Float64Array;
}
export declare const growGraph: (b: G.Extent, nodes: Layout.Graph["nodes"], x: Float64Array, y: Float64Array, routes: ReadonlyArray<Float64Array>) => void;
export declare const boxOf: (k: DetourCtx, out: DetourOut, id: string) => P.Box | undefined;
export declare const boxesAround: (k: DetourCtx, out: DetourOut) => void;
export declare const reroute: (k: DetourCtx, out: DetourOut) => void;
export declare const around: (k: DetourCtx, out: DetourOut) => void;
/**
 * A line's end at a part that stands in for another, put on that part's border: snapped out when it lies inside,
 * carried on when it stops short, and left as it is when it is on the border already (within 0.75 px).
 */
export declare const fixEnd: (k: DetourCtx, out: DetourOut, i: number, id: string, atEnd: boolean) => void;
