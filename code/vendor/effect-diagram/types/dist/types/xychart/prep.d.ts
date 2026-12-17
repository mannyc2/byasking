/**
 * XY chart, what its three layouts share: the author's rules, the rows' order, the value range, the fonts, the title
 * and the legend. Plain.
 */
import type * as Diagram from "@effect-diagram/core/Diagram";
import type * as Layout from "@effect-diagram/layout/Layout";
import type * as Text from "@effect-diagram/text/Text";
import type { XyChart } from "./model.js";
export declare const honors: ReadonlyArray<Layout.Tag>;
export declare const layouts: ReadonlyArray<string>;
export type Label = {
    box: Text.Box;
    x: number;
    top: number;
    anchor: "start" | "middle" | "end";
    font: Text.Font;
};
export type Piece = {
    text: string;
    box: Text.Box;
    font: Text.Font;
    series: number;
};
export declare const LARGEST = 1e+300;
/**
 * A range Scale can step through: wider than the numbers' precision (ticks step from one end to the other, and
 * 10¹⁷ + 1 is 10¹⁷), low below high. Ends given high first are turned round; a range of one value is widened to 0.
 */
export declare const span: (lo: number, hi: number) => readonly [number, number];
/**
 * The value axis's range a chart draws, before it is rounded: every value held, an author's range widened to hold
 * them, a bar chart's reaching 0. What sibling charts share (`resolve`).
 */
export declare const valueRange: (model: XyChart) => readonly [number, number];
export type Prep = ReturnType<typeof prepare>;
/** Rules, order, the value range, fonts, the title and the legend: what every layout shares. */
export declare const prepare: (model: XyChart, context: Diagram.DrawEnv) => {
    model: XyChart;
    m: import("@effect-diagram/scene/Look").Metrics;
    g: number;
    measure: Text.Measure;
    rules: {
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
    name: "rows" | "compact" | "columns";
    vertical: boolean;
    fonts: {
        title: Text.Font;
        label: Text.Font;
        tick: Text.Font;
        axis: Text.Font;
        value: Text.Font;
        other: Text.Font;
    };
    W: number;
    margin: number;
    inner: number;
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
    order: number[];
    n: number;
    barSeries: number[];
    lineSeries: number[];
    valueOf: (row: number, s: number) => number | null;
    gapRule: (from: string, to: string) => number | undefined;
    plotSize: {
        readonly _tag: "Size";
        readonly targets: Layout.Targets;
        readonly width?: number;
        readonly height?: number;
        readonly minWidth?: number;
        readonly aspect?: number;
    } | undefined;
    thickness: Map<number, number>;
    extra: number[];
    lo: number;
    hi: number;
    fmt: (v: number) => string;
    tick: (v: number) => string;
    direct: (row: number) => ReadonlyArray<Piece>;
    top: number;
    title: Label | undefined;
    base: ([lo, hi]: ReadonlyArray<number | string>) => number;
    nice: boolean;
    numericX: boolean;
    legend: {
        x: number;
        top: number;
        maxWidth: number;
    } | undefined;
    legendH: number;
    valueTitle: Text.Box | undefined;
    categoryTitle: Text.Box | undefined;
    widthOf: (p: ReadonlyArray<Piece>) => number;
    tickW: (l: string) => number;
    lines: (text: string, maxWidth: number) => Text.Box;
};
