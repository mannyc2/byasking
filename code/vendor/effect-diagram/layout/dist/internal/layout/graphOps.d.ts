export interface Csr {
    readonly start: Int32Array;
    readonly to: Int32Array;
    readonly len: Int32Array;
}
export interface Dag {
    readonly from: Int32Array;
    readonly to: Int32Array;
    readonly es: ReadonlyArray<number>;
    readonly rev: Uint8Array;
}
/** Counting-sort CSR over `0..count-1` keyed by non-negative `keys[i]`; omits `vals` to store item indices. */
export declare const csr: (buckets: number, keys: Int32Array, vals: Int32Array | undefined, count: number, len?: Int32Array) => Csr;
/** Source (`dst = false`) or target (`dst = true`) of edge `k` in the acyclic orientation. */
export declare const endAt: (d: Dag, k: number, dst: boolean) => number;
/** Edge ends and back-edges (`rev[k] === 1`) closing cycles, found by iterative DFS in input order. */
export declare const acyclic: (n: number, edges: ReadonlyArray<{
    readonly from: string;
    readonly to: string;
}>, index: ReadonlyMap<string, number>) => Dag;
/** Plain binary min-heap keyed by numeric cost, storing integer items without tuple churn. */
export declare class MinHeap {
    private readonly k;
    private readonly v;
    push(cost: number, val: number): void;
    pop(): readonly [number, number] | undefined;
}
/** Kahn topological sort over CSR `fwd` (`O(V+E)` FIFO without `priority`, `O((V+E) log V)` MinHeap with it). */
export declare const topoSort: (n: number, fwd: Csr, indeg: Int32Array, priority?: (u: number) => number, appendRest?: boolean) => Array<number>;
/** Node ids in topological order along flow (back-edges reversed, input order among ties). */
export declare const flowOrder: (nodes: ReadonlyArray<{
    readonly id: string;
}>, edges: ReadonlyArray<{
    readonly from: string;
    readonly to: string;
}>) => Array<string>;
