import * as Layout from "@effect-diagram/layout/Layout";
import * as Scene from "@effect-diagram/scene/Scene";
/** A part a rule may name: its collection, its key and its element (for selectors). */
export interface Named {
    /** Its collection in the model (`slices`). */
    readonly collection: string;
    /** Its key in that collection. */
    readonly key: string;
    /** The model element itself, for selectors that match on its fields. */
    readonly element: unknown;
}
/**
 * A chart's rules: the tags it does not honour (`unhonored`) and an engine it has none of (`unknown-engine`; its own
 * `layouts`, which its forms name, are not) said once; targets as part keys; numbers held to a sane range and said
 * as `unmet` when they were not (a Size of 10⁹ px).
 */
export declare const rules: (settings: Layout.Settings, parts: ReadonlyArray<Named>, type: string, honors: ReadonlyArray<Layout.Tag>, layouts?: ReadonlyArray<string>) => {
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
    unmet: (r: Layout.Rule, why: string, index?: number) => void;
    targets: (t: Layout.Targets) => string[];
    of: <T extends Layout.Tag>(tag: T) => (Extract<{
        readonly group: string;
        readonly _tag: "Group";
        readonly engine?: string;
        readonly gap?: number;
        readonly direction?: "TB" | "BT" | "LR" | "RL";
    }, {
        readonly _tag: T;
    }> | Extract<{
        readonly _tag: "Pin";
        readonly part: string;
        readonly form?: string;
        readonly x?: number;
        readonly y?: number;
    }, {
        readonly _tag: T;
    }> | Extract<{
        readonly _tag: "Order";
        readonly targets: Layout.Targets;
        readonly axis?: "flow" | "across";
        readonly by?: string;
    }, {
        readonly _tag: T;
    }> | Extract<{
        readonly _tag: "Rank";
        readonly targets: Layout.Targets;
        readonly rank: "first" | "same" | "last";
    }, {
        readonly _tag: T;
    }> | Extract<{
        readonly axis: "x" | "y";
        readonly _tag: "Align";
        readonly targets: Layout.Targets;
        readonly at?: "end" | "center" | "start";
    }, {
        readonly _tag: T;
    }> | Extract<{
        readonly _tag: "Distribute";
        readonly targets: Layout.Targets;
        readonly axis: "x" | "y";
    }, {
        readonly _tag: T;
    }> | Extract<{
        readonly _tag: "Nudge";
        readonly targets: Layout.Targets;
        readonly dx?: number;
        readonly dy?: number;
    }, {
        readonly _tag: T;
    }> | Extract<{
        readonly _tag: "Gap";
        readonly from: string;
        readonly to: string;
        readonly axis: "x" | "y";
        readonly min: number;
    }, {
        readonly _tag: T;
    }> | Extract<{
        readonly _tag: "Near";
        readonly targets: Layout.Targets;
        readonly gap?: number;
    }, {
        readonly _tag: T;
    }> | Extract<{
        readonly _tag: "Port";
        readonly end: "from" | "to" | "both";
        readonly lines: Layout.Targets;
        readonly side: "end" | "left" | "right" | "start" | "bottom" | "top" | "before" | "after";
        readonly order?: number;
    }, {
        readonly _tag: T;
    }> | Extract<{
        readonly _tag: "Size";
        readonly targets: Layout.Targets;
        readonly width?: number;
        readonly height?: number;
        readonly minWidth?: number;
        readonly aspect?: number;
    }, {
        readonly _tag: T;
    }>)[];
    hold: (r: Layout.Rule, v: number, [lo, hi]: readonly [number, number]) => number;
};
/**
 * What `rules` gives back: the problems found, the rules of a tag (`of`), targets as part keys (`targets`), and
 * `unmet` and `hold` to report a rule the drawing could not meet or held to a range.
 */
export type Rules = ReturnType<typeof rules>;
/** Finds the last `Size` rule targeting `target`, reporting any rule matching none of `allow` as unmet. */
export declare const sizeRule: (r: Rules, target: string, why: string, allow?: (k: string) => boolean) => {
    readonly _tag: "Size";
    readonly targets: Layout.Targets;
    readonly width?: number;
    readonly height?: number;
    readonly minWidth?: number;
    readonly aspect?: number;
} | undefined;
/** Reads a `Gap` rule between `from` and `to`, clamped to `[0, max]`, else `fallback`. */
export declare const gapOf: (r: Rules, from: string, to: string, fallback: number, max: number) => number;
/** Resolves `Nudge` rules into a `key -> [dx, dy]` px offset map (clamped to ±50 em). */
export declare const nudges: (r: Rules, em: number) => Map<string, readonly [number, number]>;
/** Shifts marks whose `part` (or `id` when `includeId`), or any `parts` entry, appears in `moved`. */
export declare const applyNudges: (marks: ReadonlyArray<Scene.Mark>, moved: ReadonlyMap<string, readonly [number, number]>, includeId?: boolean) => Array<Scene.Mark>;
