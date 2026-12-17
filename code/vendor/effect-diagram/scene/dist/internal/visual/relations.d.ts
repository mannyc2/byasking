import { type Laid } from "./laid.js";
import * as Names from "./refs.js";
import type { Align, Distribute } from "./refs.js";
import type { AnchorExpr } from "./visualTypes.js";
type Axis = "x" | "y";
interface Touch {
    readonly node: Laid;
    readonly axis: Axis;
}
/** A relation made ready to run: what it reads and writes, the frame it is about, and how it moves its nodes. */
export interface Op {
    readonly id: string;
    readonly order: number;
    readonly reads: ReadonlyArray<Touch>;
    readonly writes: ReadonlyArray<Touch & {
        readonly dimension: string;
    }>;
    readonly frame: Laid;
    /** Moves the nodes; how far the farthest moved. */
    readonly run: () => number;
}
/** The most rounds a scope settles in. */
export declare const ROUNDS = 8;
/** Movement under this is none. */
export declare const EPS = 0.000001;
/** An align relation as an op, owning what it writes as `id`: its nodes moved to the guide's value on its axis. */
export declare const alignOp: (scope: Laid, r: Align, nodes: ReadonlyArray<Laid>, order: number, id: string) => Op;
/** A distribute relation as an op, owning what it writes as `id`: each node after the one before it, by the gap. */
export declare const distributeOp: (scope: Laid, r: Distribute, nodes: ReadonlyArray<Laid>, order: number, id: string) => Op;
/** A `place` at an anchor as an op: the node's top-left moved to the anchor's point. */
export declare const placeOp: (scope: Laid, l: Laid, at: AnchorExpr, idx: Names.Index, order: number) => Op;
/** The ops in dependency order; a cycle fails with `Cycle`, naming its relations. */
export declare const ordered: (ops: ReadonlyArray<Op>) => ReadonlyArray<Op>;
export {};
