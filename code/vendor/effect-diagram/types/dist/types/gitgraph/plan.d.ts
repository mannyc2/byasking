import * as Problem from "@effect-diagram/doc/Problem";
import type { GitGraph } from "./model.js";
export type Plan = {
    /** Commit keys: ids, else places (`#3`). */
    readonly keys: ReadonlyArray<string>;
    /** Branch ids in lane order, with any a commit names that `branches` leaves out. */
    readonly lanes: ReadonlyArray<string>;
    /** Each commit's parents: the one before it on its branch, else where its branch starts; then a merge's. */
    readonly parents: ReadonlyArray<ReadonlyArray<number>>;
    /** How many of `from`'s commits each branch with a `from` starts after. */
    readonly at: ReadonlyMap<string, number>;
    /** Each lane's last commit, else the commit it starts from, else -1. */
    readonly tips: ReadonlyMap<string, number>;
    readonly problems: ReadonlyArray<Problem.Problem>;
};
export declare const plan: (m: GitGraph) => Plan;
/** The plan's problems: what Mermaid refuses to draw. */
export declare const lint: (model: GitGraph) => ReadonlyArray<Problem.Problem>;
