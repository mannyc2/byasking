/**
 * XY chart, the layout. Three, named by the forms in `settings.engine`, widest first:
 *
 * - `columns`: the chart as written. Vertical: bars up, categories across, each category label wrapped to its band
 *   on at most two lines, never inside a word. Horizontal: categories down a label column (a third of the room at
 *   most, two lines), bars across, line series as ticks, values at the bar's end ("47.1 / 47.8").
 * - `compact`: one line per category, label and value on it with the bar between (L-tall-rails): the horizontal
 *   layout with each label on one line.
 * - `rows`, the rail: a label row (name left, values right) above each bar, on a shared value axis (r11).
 *
 * A layout that cannot hold every label returns the width it needs, so fitting moves to the next form; nothing is
 * thinned or dropped. Sizes come from the look and from `Size` and `Gap` rules; `Order` reorders rows. Plain.
 */
import type * as Diagram from "@effect-diagram/core/Diagram";
import type { XyChart } from "./model.js";
import { type Label, type Piece } from "./prep.js";
export type { Label } from "./prep.js";
type Box = {
    row: number;
    series: number;
    x: number;
    y: number;
    width: number;
    height: number;
};
type Value = {
    row: number;
    pieces: ReadonlyArray<Piece>;
    x: number;
    top: number;
    anchor: Label["anchor"];
    halo: boolean;
};
type Note = Label & {
    row: number;
    series: number;
};
type Seg4 = readonly [number, number, number, number];
export type Placed = ReturnType<typeof layout>;
export declare const layout: (model: XyChart, context: Diagram.DrawEnv) => {
    height: number;
    layout: "rows" | "compact" | "columns";
    vertical: boolean;
    title: Label | undefined;
    legend: {
        x: number;
        top: number;
        maxWidth: number;
    } | undefined;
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
        unmet: (r: import("@effect-diagram/layout/Layout").Rule, why: string, index?: number) => void;
        targets: (t: import("@effect-diagram/layout/Layout").Targets) => string[];
        of: <T extends import("@effect-diagram/layout/Layout").Tag>(tag: T) => (Extract<{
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
            readonly targets: import("@effect-diagram/layout/Layout").Targets;
            readonly axis?: "flow" | "across";
            readonly by?: string;
        }, {
            readonly _tag: T;
        }> | Extract<{
            readonly _tag: "Rank";
            readonly targets: import("@effect-diagram/layout/Layout").Targets;
            readonly rank: "first" | "same" | "last";
        }, {
            readonly _tag: T;
        }> | Extract<{
            readonly axis: "x" | "y";
            readonly _tag: "Align";
            readonly targets: import("@effect-diagram/layout/Layout").Targets;
            readonly at?: "end" | "center" | "start";
        }, {
            readonly _tag: T;
        }> | Extract<{
            readonly _tag: "Distribute";
            readonly targets: import("@effect-diagram/layout/Layout").Targets;
            readonly axis: "x" | "y";
        }, {
            readonly _tag: T;
        }> | Extract<{
            readonly _tag: "Nudge";
            readonly targets: import("@effect-diagram/layout/Layout").Targets;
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
            readonly targets: import("@effect-diagram/layout/Layout").Targets;
            readonly gap?: number;
        }, {
            readonly _tag: T;
        }> | Extract<{
            readonly _tag: "Port";
            readonly end: "from" | "to" | "both";
            readonly lines: import("@effect-diagram/layout/Layout").Targets;
            readonly side: "end" | "left" | "right" | "start" | "bottom" | "top" | "before" | "after";
            readonly order?: number;
        }, {
            readonly _tag: T;
        }> | Extract<{
            readonly _tag: "Size";
            readonly targets: import("@effect-diagram/layout/Layout").Targets;
            readonly width?: number;
            readonly height?: number;
            readonly minWidth?: number;
            readonly aspect?: number;
        }, {
            readonly _tag: T;
        }>)[];
        hold: (r: import("@effect-diagram/layout/Layout").Rule, v: number, [lo, hi]: readonly [number, number]) => number;
    };
    width: number;
    baseline: Seg4;
    valueTitle: Label | undefined;
    categoryTitle: Label | undefined;
    bare?: boolean | undefined;
    ticks: (Label & {
        line: Seg4;
    })[];
    categories: (Label & {
        row: number;
        halo?: boolean | undefined;
    })[];
    bars: Box[];
    lines: {
        series: number;
        points: ReadonlyArray<readonly [number, number] | null>;
    }[];
    dots: Box[];
    ticksOf: Box[];
    values: Value[];
    notes: Note[];
    footnotes: Note[];
};
