/**
 * Shared CSS style/class rules, graph bracket table, group helpers, front-matter splitting, and span tracking.
 */
import type * as Problem from "@effect-diagram/doc/Problem";
import type * as Grammar from "@effect-diagram/grammar/Grammar";
import type * as Layout from "@effect-diagram/layout/Layout";
import type * as Look from "@effect-diagram/scene/Look";
import { type Titled } from "./meta.js";
type Style = {
    -readonly [K in keyof Look.Style]: Look.Style[K];
};
type Fronted = Titled & {
    readonly layout?: Layout.Settings | undefined;
    readonly look?: Look.Override | undefined;
};
/**
 * A node's shape by its brackets, as flowchart and block write them: opening, closing and shape, the longest openings
 * first so a reader can try them in order.
 */
export declare const BRACKETS: ReadonlyArray<readonly [string, string, string]>;
/** Adds the class `name` to a part's space-separated `class`, once. */
export declare const classify: (part: {
    class?: string | undefined;
}, name: string) => void;
/** Mermaid's CSS as a look style: entries missing `:` or unsupported properties are reported `lossy`. */
export declare const styleOf: (css: string, cx?: {
    readonly report: Grammar.Report;
}) => Style;
/** A look style as Mermaid's CSS, or `undefined` when Mermaid's lines cannot hold it. */
export declare const cssOf: (set: Look.Style) => string | undefined;
/**
 * A look rule as one Mermaid line, or undefined: a class's as `classDef <class> <css>`, the collection `coll`'s as
 * `classDef default <css>`, one part's of `coll` that `has` as `style <id> <css>`.
 */
export declare const ruleLine: (r: Look.Rule, coll: string, has: (id: string) => boolean) => string | undefined;
/**
 * `ruleLine` for a type with several collections: the collection is the rule's first id's (else `defColl`), and the
 * part is the one `keyOf` finds.
 */
export declare const multiRuleLine: (r: Look.Rule, defColl: string, keyOf: (id: string) => string | undefined) => string | undefined;
/** The part key (`collection/id`) of `id` in the first of `colls` that holds it, or undefined. */
export declare const findKey: (colls: ReadonlyArray<readonly [string, ReadonlyArray<{
    readonly id?: string | undefined;
}> | undefined]>, id: string) => string | undefined;
/**
 * A look override split for writing: its trailing rules that Mermaid's lines can hold, as those lines (`line`), and the
 * rest, which front matter carries.
 */
export declare const carry: (look: Look.Override | undefined, line: (r: Look.Rule) => string | undefined) => {
    lines: string[];
    look: {
        name?: string | undefined;
        metrics?: { readonly [K in keyof Look.Metrics]?: K extends "maxWidth" ? Look.Metrics[K] : Partial<Look.Metrics[K]>; } | undefined;
        light?: Partial<Look.Palette> | undefined;
        dark?: Partial<Look.Palette> | undefined;
        shapes?: Readonly<Record<string, Look.ShapeDef>> | undefined;
        markers?: Readonly<Record<string, Look.MarkerDef>> | undefined;
        motion?: Partial<Look.Motion> | undefined;
        types?: Readonly<Record<string, Look.Override>> | undefined;
        defs?: import("@effect-diagram/scene/Scene").Defs | undefined;
    } | undefined;
};
/** A `class a,b name1,name2` line: `apply` gets each id with each class name. */
export declare const classLine: <S, B = Grammar.NoScope>(apply: (s: S, id: string, name: string, cx: Grammar.Context<S, B>) => void) => Grammar.Pattern<S, B>;
/**
 * A `classDef <name> <css>` line as a look rule (`styleOf`): `default` styles the collection `coll`, any other name a
 * class.
 */
export declare const classDefLine: <S>(coll: string, rules: (s: S) => Array<Look.Rule>) => Grammar.Pattern<S, Readonly<Record<never, never>>>;
/** A `style <id> <css>` line as a look rule for the part `coll/<idOf(id)>`. */
export declare const styleLine: <S>(coll: string, rules: (s: S) => Array<Look.Rule>, idOf?: (id: string) => string) => Grammar.Pattern<S, Readonly<Record<never, never>>>;
/** A `style <id> <css>` line kept as `[id, style]` until the parts are known (`applyStyles`). */
export declare const deferStyle: <S>(styled: (s: S) => Array<readonly [string, Look.Style]>) => Grammar.Pattern<S, Readonly<Record<never, never>>>;
/** Deferred `style` lines as look rules for the parts `keyOf` finds; a style that names no part is reported `lossy`. */
export declare const applyStyles: (cx: {
    readonly report: Grammar.Report;
}, styled: ReadonlyArray<readonly [string, Look.Style]>, rules: Array<Look.Rule>, keyOf: (id: string) => string | undefined) => void;
/** The scope of a group block (a subgraph, a flow): its id, and the ids first named inside it. */
export type Group = {
    readonly id: string;
    readonly seen: Set<string>;
};
/**
 * A group block's open line: the group `id` in `groups` (made by `make` with its parent, the enclosing group's id,
 * when it is new; its span kept under `spanKey`), and the block's scope set to it with nothing seen yet.
 */
export declare const openGroup: <S, B extends Group, V>(cx: Grammar.Context<S, B>, groups: Map<string, V>, id: string, make: (parent: string | undefined) => NoInfer<V>, spans: Map<string, Problem.Span>, spanKey: string) => V;
/**
 * A block's close, for grammars whose blocks own the parts first named inside them: each id the block saw (its `seen`)
 * without an owner gets the block's id.
 */
export declare const closeOwner: <S, B extends Group>(ownerOf: (s: S) => Map<string, string>) => (s: S, cx: Grammar.Context<S, B>) => void;
/**
 * The trailing layout rules that only set a group's direction (a `Group` rule with `direction` for one of `groups`):
 * the ones a grammar writes as `direction` lines inside its groups.
 */
export declare const groupDirs: (rules?: ReadonlyArray<Layout.Rule>, groups?: ReadonlyArray<{
    readonly id: string;
}>) => ({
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
/** Writes `class <id> <names>` for each part with classes; `onMissing` for one without an id. */
export declare const emitClasses: (parts: ReadonlyArray<{
    readonly id?: string | undefined;
    readonly class?: string | undefined;
}>, say: (s: string) => void, onMissing?: () => void) => void;
/**
 * A graph type's front matter: the title, a description that spans lines, the layout settings less their direction and
 * the rules `drop` takes, and the look override less the rules written as lines (`carry` with `rule`).
 */
export declare const graphFront: (m: Fronted, coll: string, has: (id: string) => boolean, drop?: (_: Layout.Rule) => boolean, rule?: (r: Look.Rule) => string | undefined) => {
    layout: {
        engine?: string | undefined;
        spacing?: {
            readonly node?: number | undefined;
            readonly rank?: number | undefined;
        } | undefined;
        routes?: "curved" | "orthogonal" | "straight" | undefined;
        edgeLabels?: "inline" | "beside" | "notes" | undefined;
        forms?: ReadonlyArray<string> | undefined;
    } | undefined;
    look: {
        name?: string | undefined;
        metrics?: { readonly [K in keyof Look.Metrics]?: K extends "maxWidth" ? Look.Metrics[K] : Partial<Look.Metrics[K]>; } | undefined;
        light?: Partial<Look.Palette> | undefined;
        dark?: Partial<Look.Palette> | undefined;
        shapes?: Readonly<Record<string, Look.ShapeDef>> | undefined;
        markers?: Readonly<Record<string, Look.MarkerDef>> | undefined;
        motion?: Partial<Look.Motion> | undefined;
        types?: Readonly<Record<string, Look.Override>> | undefined;
        defs?: import("@effect-diagram/scene/Scene").Defs | undefined;
    } | undefined;
    description?: string;
    title?: string;
};
/** Gets or creates `key` in `map`, recording `span` under `spanKey` on first insertion. */
export declare const ensure: <V>(map: Map<string, V>, key: string, make: () => NoInfer<V>, spans: Map<string, Problem.Span>, span: Problem.Span, spanKey?: string) => V;
/** An empty map of spans by key, for `ensure`. */
export declare const spans: () => Map<string, {
    readonly line: number;
    readonly column: number;
    readonly endLine: number;
    readonly endColumn: number;
}>;
/** A grammar state's title and description, both unset. */
export declare const titled: () => {
    title: string | undefined;
    description: string | undefined;
};
/** A graph grammar's state to start from: title, description, direction (`way`), spans and look rules. */
export declare const graphHead: () => {
    way: "TB" | "BT" | "LR" | "RL" | undefined;
    spans: Map<string, {
        readonly line: number;
        readonly column: number;
        readonly endLine: number;
        readonly endColumn: number;
    }>;
    rules: Look.Rule[];
    title: string | undefined;
    description: string | undefined;
};
/** Flushes recorded per-item spans into `cx.track` once a deferred-build collection is finalized (#1). */
export declare const flushSpans: <S, A>(cx: Pick<Grammar.Context<S>, "track">, collection: string, items: ReadonlyArray<A>, spanOf: (item: A, index: number) => Problem.Span | undefined) => void;
export {};
