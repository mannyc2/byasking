/**
 * GitGraph, the model Schema: branches, and the commits made on them in order.
 *
 * Collections are flat: `branches` (lanes; the first is the main one) and `commits` (in the order they are made). A
 * branch starts from another (`from`) after that branch's first `at` commits, by default all it has when the
 * branch's own first commit is made; at 0 it starts where `from` starts, and with no `from` it starts from nothing.
 * A commit's parents are the commit before it on its branch (or the commit its branch starts from) and, for a
 * merge, the last commit of the branch it takes in (`merge`). A cherry-pick copies the commit `pick` names, and for
 * a merge the change from its `parent`.
 *
 * Ids are Mermaid's where they are ids. A Mermaid commit id or branch name that is not (`feat(api): x`,
 * `feature/login`) is kept as `label` or `name` beside an id made from it.
 *
 * @since 1.0.0
 */
import * as M from "@effect-diagram/core/kit/Model";
import * as Schema from "effect/Schema";
export declare const Branch: Schema.Struct<{
    id: Schema.String;
    /** The name as written, when it is no id. */
    name: Schema.optionalKey<Schema.String>;
    /** Lanes sort by order; a branch without one sorts in the order branches are listed. */
    order: Schema.optionalKey<Schema.Finite>;
    from: Schema.optionalKey<Schema.String>;
    at: Schema.optionalKey<Schema.Int>;
}>;
export declare const Commit: Schema.Struct<{
    id: Schema.optionalKey<Schema.String>;
    /** Mermaid's id as written, when it is no id. */
    label: Schema.optionalKey<Schema.String>;
    branch: Schema.String;
    message: Schema.optionalKey<Schema.String>;
    kind: Schema.optionalKey<Schema.Literals<readonly ["reverse", "highlight"]>>;
    tags: Schema.optionalKey<Schema.$Array<Schema.String>>;
    merge: Schema.optionalKey<Schema.String>;
    pick: Schema.optionalKey<Schema.String>;
    parent: Schema.optionalKey<Schema.String>;
}>;
declare const _Model: Schema.Struct<{
    readonly title: Schema.optionalKey<Schema.String>;
    readonly description: Schema.optionalKey<Schema.String>;
    readonly look: Schema.optionalKey<Schema.Codec<import("@effect-diagram/scene/Look").Override, unknown, never, never>>;
    readonly layout: Schema.optionalKey<Schema.Codec<import("@effect-diagram/layout/Layout").Settings, import("@effect-diagram/layout/Layout").Settings, never, never>>;
} & {
    /** Branch names drawn (default true). */
    showBranches: Schema.optionalKey<Schema.Boolean>;
    /** Commit labels drawn (default true). */
    showCommitLabel: Schema.optionalKey<Schema.Boolean>;
    /** Commits as far from the root share a column (wide only). */
    parallelCommits: Schema.optionalKey<Schema.Boolean>;
    branches: Schema.$Array<Schema.Struct<{
        id: Schema.String;
        /** The name as written, when it is no id. */
        name: Schema.optionalKey<Schema.String>;
        /** Lanes sort by order; a branch without one sorts in the order branches are listed. */
        order: Schema.optionalKey<Schema.Finite>;
        from: Schema.optionalKey<Schema.String>;
        at: Schema.optionalKey<Schema.Int>;
    }>>;
    commits: Schema.$Array<Schema.Struct<{
        id: Schema.optionalKey<Schema.String>;
        /** Mermaid's id as written, when it is no id. */
        label: Schema.optionalKey<Schema.String>;
        branch: Schema.String;
        message: Schema.optionalKey<Schema.String>;
        kind: Schema.optionalKey<Schema.Literals<readonly ["reverse", "highlight"]>>;
        tags: Schema.optionalKey<Schema.$Array<Schema.String>>;
        merge: Schema.optionalKey<Schema.String>;
        pick: Schema.optionalKey<Schema.String>;
        parent: Schema.optionalKey<Schema.String>;
    }>>;
}>;
export interface GitGraph extends M.Of<typeof _Model> {
}
export type Branch = typeof Branch.Type;
export type Commit = typeof Commit.Type;
export declare const Model: Schema.Codec<GitGraph, unknown>;
export {};
