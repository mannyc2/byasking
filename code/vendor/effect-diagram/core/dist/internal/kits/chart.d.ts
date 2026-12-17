/**
 * The rest of the chart kit: a chart's room, a label's unbreakable pieces and its widest, numbers as people write
 * them, lint warnings, marks that carry their part, key and row, legends that wrap rather than drop, and the scene a
 * chart returns. Plain: no Effect, no Schema.
 */
import * as Problem from "@effect-diagram/doc/Problem";
import type * as Look from "@effect-diagram/scene/Look";
import * as Scene from "@effect-diagram/scene/Scene";
import type * as Text from "@effect-diagram/text/Text";
import type * as Diagram from "../../Diagram.js";
import * as Compose from "./compose.js";
import { type Rect } from "./dodge.js";
/**
 * The drawing's width (the room, else `natural`, never past the look's max width for the type) and its margin:
 * phones and narrow columns (under 600 px) take the narrow margin (r11).
 */
export declare const room: (context: Diagram.DrawEnv, type: string, natural: number) => {
    width: number;
    margin: number;
};
/** The pieces a label never breaks inside: words, split after punctuation as wrapping does. */
export declare const pieces: (text: string) => Array<string>;
/** The widest piece of a label: what a column must hold so no word breaks. */
export declare const widest: (measure: Text.Measure, font: Text.Font, text: string) => number;
/**
 * Numbers as people write them: thousands grouped, at most `digits` decimals, trailing zeros dropped (what
 * `toLocaleString("en-US", { maximumFractionDigits })` writes). Plain: a formatter per call took 84% of a pie's
 * draw (s4-9e), and the first `Intl.NumberFormat` of a process costs about 0.8 ms.
 */
export declare const formatNumber: (v: number, digits?: number) => string;
/** A share as a percentage: one decimal under 10%, none above; a share that rounds to 0.0% is `<0.1%`, never 0%. */
export declare const percent: (share: number) => string;
/** A lint's warning at `at`, with the fix that puts `value` there when there is one. */
export declare const warn: (code: Problem.Problem["code"], at: string, message: string, value?: Problem.Problem["expected"]) => {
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
/** A list cut or padded to `n`. */
export declare const fitted: <A>(list: ReadonlyArray<A>, n: number, fill: A) => Array<A>;
/** The model part, morph key and data row a mark draws, and other parts it draws too (a bar's series). */
export interface Tags {
    /** The model part it draws (`slices/a`). */
    readonly part?: string | undefined;
    /** A stable key for morphs across types (a bar and a slice of the same row). */
    readonly key?: string | undefined;
    /** The data row it draws. */
    readonly row?: number | undefined;
    /** Other parts it draws too (a bar's series). */
    readonly parts?: ReadonlyArray<string> | undefined;
}
/** Where a label goes and how it reads: its box's top, `x` at its start (the default), middle or end. */
export interface At {
    /** Where the label is anchored across: its start, middle or end, as `anchor` says. */
    readonly x: number;
    /** Its box's top. */
    readonly top: number;
    /** `start` (the default), `middle` or `end`. */
    readonly anchor?: Scene.Text["anchor"] | undefined;
    /** Its role, `label` by default. */
    readonly role?: Scene.Role | undefined;
    /** Its colour, `text` by default. */
    readonly fill?: string | undefined;
}
/** A measured label: a `label` in `text` colour unless `at` says otherwise. */
export declare const text: (id: string, box: Text.Box, font: Text.Font, at: At, t?: Tags) => Scene.Text;
/**
 * An arc as cubics of at most a quarter turn, appended to `out` (which ends at the arc's start). Angles in radians
 * from twelve o'clock, clockwise.
 */
export declare const arc: (out: Array<number>, cx: number, cy: number, r: number, a0: number, a1: number) => Array<number>;
/** An outline as a mark. */
export declare const path: (id: string, role: Scene.Role, o: Scene.Outline, paint: Scene.Paint, t?: Tags) => Scene.Path;
/** A rectangle mark over a box; `radius` 0 is square. */
export declare const rect: (id: string, role: Scene.Role, b: Rect, paint: Scene.Paint, t?: Tags, radius?: number) => Scene.Rect;
/** A polyline as an open outline of straight cubics. */
export declare const line: (id: string, role: Scene.Role, xy: ReadonlyArray<number>, paint: Scene.Paint, t?: Tags) => Scene.Path;
/** A circle mark, with optional tags and accessible `label`. */
export declare const circle: (id: string, role: Scene.Role, [cx, cy, r]: readonly [number, number, number], paint: Scene.Paint, t?: Tags, label?: string) => Scene.Ellipse;
/** A canvas-coloured box under a label that crosses grid lines (r11). */
export declare const halo: (id: string, b: Rect, pad: number, t?: Tags) => Scene.Rect;
/**
 * Places boxes along one axis, in order and `gap` apart, as near their wished starts as that allows (least squares,
 * by pooling adjacent violators): a crowd spreads both ways round where it wants to be.
 */
export declare const spread: (wish: ReadonlyArray<number>, size: ReadonlyArray<number>, gap: number) => Array<number>;
/** One series or slice in a legend: its swatch and its name, and the tags their marks carry. */
export interface LegendItem extends Tags {
    /** What its marks' ids start with (`<id>.swatch`, `<id>.text`). */
    readonly id: string;
    /** The name it shows. */
    readonly text: string;
    /** A box, or a line for a line series. */
    readonly swatch: "box" | "line";
    /** The series' paint; a dashed box is drawn as its dashed outline. */
    readonly paint: Scene.Paint;
}
/** Where legend items go in rows from `x`, wrapping at `maxWidth`, and the height they take. Nothing is left out. */
export declare const legendFlow: (texts: ReadonlyArray<string>, at: {
    readonly x: number;
    readonly top: number;
    readonly maxWidth: number;
}, m: Look.Metrics, measure: Text.Measure) => {
    at: {
        x: number;
        top: number;
        box: Text.Box;
    }[];
    height: number;
};
/**
 * Legend marks: a swatch (a box, or a line for a line series) and the series' name for each item. A box whose series
 * is dashed is drawn as its dashed outline, so two series in one colour read apart.
 */
export declare const legend: (items: ReadonlyArray<LegendItem>, at: {
    readonly x: number;
    readonly top: number;
    readonly maxWidth: number;
}, m: Look.Metrics, measure: Text.Measure) => {
    marks: Scene.Mark[];
    height: number;
};
/**
 * The scene a chart returns: rule problems on `layout`, what the drawing moved on `fit`; fitting fills the rest. Its
 * marks compile through the public `Visual` (kit `compose`), each part a node at its box (`boxes`, a plot's frame).
 */
export declare const finish: (o: {
    readonly type: string;
    readonly width: number;
    readonly height: number;
    readonly marks: ReadonlyArray<Scene.Mark>;
    /** The look and measure the marks compile through `Visual` with: the drawing's. */
    readonly env: Pick<Diagram.DrawEnv, "look" | "measure">;
    /** The boxes a layout placed parts in; a part without one sits at its own marks' bounds. */
    readonly boxes?: Compose.Boxes | undefined;
    readonly title: string | undefined;
    readonly description: string;
    readonly layout: ReadonlyArray<Problem.Problem>;
    readonly problems: ReadonlyArray<Problem.Problem>;
    readonly points?: Readonly<Record<string, Scene.Point>> | undefined;
    readonly palette?: Readonly<Record<string, Scene.Swatch>> | undefined;
}) => Scene.Scene;
/** The least and the most a scale shows. */
export type Domain = readonly [number, number];
/**
 * How sibling charts share their scales, as Vega-Lite's `resolve`: per axis, one domain over every sibling
 * (`"shared"`, the default here, since asking is asking to line them up) or each its own (`"independent"`).
 */
export interface Resolve {
    readonly scale?: {
        readonly x?: "shared" | "independent" | undefined;
        readonly y?: "shared" | "independent" | undefined;
    } | undefined;
}
/** A chart's domains: the axes it has a domain on. */
export interface Domains {
    readonly x?: Domain | undefined;
    readonly y?: Domain | undefined;
}
/**
 * Siblings' domains as `resolve` asks: on a shared axis every sibling with a domain there gets the union of them
 * all; on an independent one each keeps its own. A sibling with no domain on an axis gets none there either.
 */
export declare const resolveDomains: (siblings: ReadonlyArray<Domains>, resolve?: Resolve) => ReadonlyArray<Domains>;
/** An axis and its plot settled together: what `settleAxis` gives. */
export interface Settled<T> {
    /** The plot's room along the axis, as the last ticks leave it. */
    readonly room: number;
    /** The last ticks made. */
    readonly ticks: T;
    /** How many times the ticks were made: 1 when the first room held. */
    readonly passes: number;
}
/**
 * An axis and its plot settled together, a bounded fixpoint: ticks for a first room, the axis as wide as their
 * widest label, the plot's room what that axis leaves (`roomFor`), then ticks again for that room, at most `passes`
 * times (default 2), stopping as soon as the room holds. Ticks depend on the room and the room on the ticks' labels,
 * so a single pass can leave ticks made for a plot the axis then narrowed or stretched.
 */
export declare const settleAxis: <T>(o: {
    readonly room: number;
    readonly ticks: (room: number) => T;
    readonly roomFor: (ticks: T) => number;
    readonly passes?: number | undefined;
}) => Settled<T>;
