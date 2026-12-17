import type * as Solver from "../../Solver.js";
import * as Cache from "./cache.js";
import { type Env, type Laid } from "./laid.js";
import type * as N from "./node.js";
import type { BoxConstraints, LayoutResult } from "./visualTypes.js";
/** An async custom layout's solve, asked for or answered. */
export interface Solve {
    readonly node: N.CustomNode;
    readonly measured: ReadonlyMap<string, Solver.Size>;
    readonly c: BoxConstraints;
    readonly result?: LayoutResult | undefined;
}
/** The async solves of a preparation: those answered so far, and those this pass needed but had no answer for. */
export interface Solves {
    readonly known: Array<Solve>;
    readonly pending: Array<Solve>;
}
/** What a layout pass runs with. */
export interface Ctx {
    readonly env: Env;
    readonly prefix: string;
    readonly cache: Cache.Store;
    readonly solves: Solves;
}
/** Whether a solve's answer is a layout result. */
export declare const isResult: (u: unknown) => u is LayoutResult;
/** A node laid out within constraints: from the cache when it is kept there, else measured and placed. */
export declare const lay: (node: N.Node, c: BoxConstraints, ctx: Ctx) => Laid;
