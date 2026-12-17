/**
 * A graph cut into its groups for the composer: each group a level with its own members, lines, rules, engine and
 * direction, laid out inner first; and what the composer knows of the engines it wrapped. Rules are narrowed to each
 * level, and one an engine does not honour comes back as a problem naming an engine that does. Plain.
 */
import * as Problem from "@effect-diagram/doc/Problem";
import type * as Layout from "./layoutTypes.js";
type Rule = Layout.Rule;
type Graph = Layout.Graph;
type Placed = Layout.Placed;
type Engine = Layout.Engine;
type Tag = Layout.Tag;
/** One group's level (the root is `""`): its own graph and engine, then its placement and box once laid out. */
export interface Level {
    readonly id: string;
    readonly graph: Graph;
    readonly edges: ReadonlyArray<number>;
    readonly engine: Engine;
    readonly gap: number | undefined;
    placed: Placed;
    minX: number;
    minY: number;
    w: number;
    h: number;
}
/** The engine each level runs: the one inside an engine composed for groups (its `level`), or the engine itself. */
export declare const flat: (e: Engine) => Engine;
/** What the composer knows of an engine: its own `meta`, else its level's, else nothing. */
export declare const metaOf: (e: Engine) => Layout.EngineMeta;
/** The rules every engine honours, as the composer applies them after placement. */
export declare const ALWAYS: ReadonlyArray<Tag>;
/** A rule the engine does not honour, with a fix naming one of `available` that does when there is one. */
export declare const unhonored: (rule: Rule, at: string, engine: Engine, available: ReadonlyArray<Engine>, group?: string) => Problem.Problem;
/** A name no engine on offer answers to, with a fix putting back `value`. */
export declare const unknownEngine: (at: string, msg: string, expected: ReadonlyArray<string>, value: string, path?: string) => {
    readonly at: string;
    readonly code: "cycle" | "duplicate-id" | "dangling-ref" | "wrong-value" | "missing-field" | "unknown-field" | "too-large" | "syntax" | "unsupported" | "lossy" | "unhonored" | "unmet" | "clash" | "pin-against-flow" | "unknown-engine" | "form-changed" | "wrapped" | "too-narrow" | "text-floor" | "scrolls" | "omitted" | "overflow" | "moved-label" | "thinned-ticks" | "low-contrast" | "small-text" | "series-too-close" | "unknown-shape" | "unknown-marker" | "overlap" | "small-target" | "split-group" | "outside-safe-area" | "missing-image" | "unknown-effect" | "unknown-preset" | `${string}/${string}`;
    readonly message: string;
    readonly severity: "error" | "warning" | "info";
    readonly span?: {
        readonly line: number;
        readonly column: number;
        readonly endLine: number;
        readonly endColumn: number;
    };
    readonly expected?: import("effect/Schema").Json;
    readonly fix?: readonly ({
        readonly path: string;
        readonly op: "add";
        readonly value: import("effect/Schema").Json;
        readonly description?: string;
    } | {
        readonly path: string;
        readonly op: "remove";
        readonly description?: string;
    } | {
        readonly path: string;
        readonly op: "replace";
        readonly value: import("effect/Schema").Json;
        readonly description?: string;
    })[];
    readonly related?: readonly string[];
};
/**
 * A graph cut into its levels. `pool`: the engines a group may name, those the run was handed first, then the
 * built-ins (the composer's `poolOf`).
 */
export declare const structure: (engine: Engine, given: Graph, spacing: Layout.Spacing, pointer?: (_r: Rule) => string, flatOnly?: boolean, pool?: ReadonlyArray<Engine>) => {
    graph: Layout.Graph;
    engine: Layout.Engine;
    pool: readonly Layout.Engine[];
    edgeGap: number;
    pointer: (_r: Rule) => string;
    problems: {
        readonly at: string;
        readonly code: "cycle" | "duplicate-id" | "dangling-ref" | "wrong-value" | "missing-field" | "unknown-field" | "too-large" | "syntax" | "unsupported" | "lossy" | "unhonored" | "unmet" | "clash" | "pin-against-flow" | "unknown-engine" | "form-changed" | "wrapped" | "too-narrow" | "text-floor" | "scrolls" | "omitted" | "overflow" | "moved-label" | "thinned-ticks" | "low-contrast" | "small-text" | "series-too-close" | "unknown-shape" | "unknown-marker" | "overlap" | "small-target" | "split-group" | "outside-safe-area" | "missing-image" | "unknown-effect" | "unknown-preset" | `${string}/${string}`;
        readonly message: string;
        readonly severity: "error" | "warning" | "info";
        readonly span?: {
            readonly line: number;
            readonly column: number;
            readonly endLine: number;
            readonly endColumn: number;
        };
        readonly expected?: import("effect/Schema").Json;
        readonly fix?: readonly ({
            readonly path: string;
            readonly op: "add";
            readonly value: import("effect/Schema").Json;
            readonly description?: string;
        } | {
            readonly path: string;
            readonly op: "remove";
            readonly description?: string;
        } | {
            readonly path: string;
            readonly op: "replace";
            readonly value: import("effect/Schema").Json;
            readonly description?: string;
        })[];
        readonly related?: readonly string[];
    }[];
    nodeIx: Map<string, number>;
    recursive: boolean;
    levelOfEdge: (string | undefined)[];
    children: Map<string, string[]>;
    order: string[];
    levels: Map<string, Level>;
    origOf: Map<{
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
    }, {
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
    }>;
    repAt: (id: string, level: string) => string | undefined;
    known: (id: string) => boolean;
    groupIx: Map<string, number>;
    parentOf: Map<string, string>;
    groupRules: Map<string, {
        readonly group: string;
        readonly _tag: "Group";
        readonly engine?: string;
        readonly gap?: number;
        readonly direction?: "TB" | "BT" | "LR" | "RL";
    }>;
    containerOf: (id: string) => string;
    chainOf: (id: string) => ReadonlyArray<string>;
    directionOf: (g: string) => Layout.Direction;
};
/** A graph cut into its levels, and what the composer says about it. */
export type K = ReturnType<typeof structure>;
/** One level's graph: its member parts and inner groups (sized by their levels), lines and narrowed rules. */
export declare const build: (k: K, id: string) => Level;
/** A level's box from its placement, around its parts and lines; a group's padded, with room for its label. */
export declare const measure: (k: K, l: Level) => void;
export {};
