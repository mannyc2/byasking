import * as Problem from "@effect-diagram/doc/Problem";
/** The branch each block that has parts takes. */
export declare const BRANCH: Readonly<Record<string, string>>;
/** Blocks hold the steps right after them, branches sit in the block that takes them, bars end only once begun. */
export declare const steps: import("effect/SchemaAST").Filter<unknown>;
/** Warnings: no participants, `over` on a block that is not a par, a participant destroyed by its own message. */
export declare const lint: (model: {
    readonly participants: ReadonlyArray<unknown>;
    readonly steps: ReadonlyArray<object>;
}) => ReadonlyArray<Problem.Problem>;
