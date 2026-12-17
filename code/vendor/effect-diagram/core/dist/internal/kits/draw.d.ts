/**
 * Shared plain scene-building, typography, path/marker, tinting, and framing primitives across all family kits
 * (`graph`, `order`, `chart`) and standalone diagram types, and the words every type's `describe` says (`says`).
 * Schema-free, Track-free, and side-effect-free.
 */
import * as Problem from "@effect-diagram/doc/Problem";
import * as Geometry from "@effect-diagram/scene/Geometry";
import * as Look from "@effect-diagram/scene/Look";
import * as Scene from "@effect-diagram/scene/Scene";
import type * as Text from "@effect-diagram/text/Text";
import type { Box } from "./dodge.js";
export type { Box };
/**
 * A step of the look's type scale (`caption`, `body`, `label`, `heading`, `title`): the size, line and weight a font is
 * set at.
 */
export type Step = keyof Look.Metrics["type"];
/** One subpath of `unitPath`: its flat cubic points, and whether it closes. */
export type SubPath = Geometry.SubPath;
type Part = string | undefined;
type At = readonly [number, number];
type Role = Scene.Role;
type Paint = Scene.Paint;
type HaloOpt = {
    readonly role?: Role;
    readonly fill?: string;
    readonly anchor?: Scene.Text["anchor"];
    readonly px?: number;
    readonly py?: number;
    readonly radius?: number;
    readonly backId?: string;
};
/** Clamps `v` into `[lo, max(lo, hi)]`. */
export declare const clamp: (v: number, lo: number, hi: number) => number;
/** Responsive margin: compact (`<480` -> narrow, else `wide / 2`) or full (`<600` -> narrow, else `wide`). */
export declare const marginOf: (m: Look.Metrics, room: number | undefined, full?: boolean) => number;
/** What a font takes from a style: a look rule's size step, weight and face, or a drawing's own (italic). */
export interface FontStyle {
    /** The step to set the text at instead of the drawing's own. */
    readonly size?: Step | undefined;
    /** The weight, over the step's. */
    readonly weight?: number | undefined;
    /** The face: the look's body font, or its monospace one. */
    readonly font?: "body" | "mono" | undefined;
    /** Italic, which only a drawing asks for (a look rule sets no slant). */
    readonly italic?: boolean | undefined;
}
/** The font at a step of the look's type scale, as a style sets it: its step, weight and face; every kit's. */
export declare const fontOf: (m: Look.Metrics, step: Step, s?: FontStyle) => Text.Font;
/** Resolves a look rule's `strokeWidth` token or literal number against `m.stroke`, falling back to `fallback`. */
export declare const strokeWidth: (m: Look.Metrics, w: Look.Style["strokeWidth"], fallback: number) => number;
/** Measures `text` wrapped at `maxWidth` without breaking any individual whitespace-delimited word. */
export declare const wrapWhole: (measure: Text.Measure, text: string, font: Text.Font, maxWidth?: number) => Text.Box;
/** Straight runs through flat points, as flat cubics. */
export declare const poly: (pts: ReadonlyArray<number>) => Array<number>;
/** Appends straight runs to flat cubic points. */
export declare const lines: (out: Array<number>, ...pts: ReadonlyArray<number>) => Array<number>;
/** Appends a quarter ellipse from the end of `out` to `(x, y)`, leaving along x first or along y first. */
export declare const quarter: (out: Array<number>, x: number, y: number, alongX: boolean) => Array<number>;
/** Polyline as straight cubic segments; closes back to the start point when `closed` is true. */
export declare const outline: (pts: ReadonlyArray<number>, closed?: boolean) => Scene.Outline;
/** A text mark from a measured box and font, its first line's top at `top`. */
export declare const text: (id: string, part: Part, role: Role, b: Text.Box, font: Text.Font, [x, top]: At, fill?: string, anchor?: Scene.Text["anchor"]) => Scene.Text;
/** A rectangle; `radius` 0 is square. */
export declare const rect: (id: string, role: Role, part: Part, [x, y, width, height]: Box, paint?: Paint, radius?: number) => {
    radius?: number;
    paint?: Scene.Paint;
    x: number;
    y: number;
    width: number;
    height: number;
    part?: never;
    _tag: "Rect";
    id: string;
    role: "label" | "legend" | "title" | "node" | "edge" | "group" | "note" | "lane" | "axis" | "grid" | "series" | "decoration" | "handle";
} | {
    radius?: number;
    paint?: Scene.Paint;
    x: number;
    y: number;
    width: number;
    height: number;
    part: string;
    _tag: "Rect";
    id: string;
    role: "label" | "legend" | "title" | "node" | "edge" | "group" | "note" | "lane" | "axis" | "grid" | "series" | "decoration" | "handle";
};
/** A path through flat cubic outline points. */
export declare const path: (id: string, role: Role, part: Part, points: ReadonlyArray<number>, paint: Paint, closed?: boolean) => {
    outline: Scene.Outline;
    paint: Scene.Paint;
    part?: never;
    _tag: "Path";
    id: string;
    role: "label" | "legend" | "title" | "node" | "edge" | "group" | "note" | "lane" | "axis" | "grid" | "series" | "decoration" | "handle";
} | {
    outline: Scene.Outline;
    paint: Scene.Paint;
    part: string;
    _tag: "Path";
    id: string;
    role: "label" | "legend" | "title" | "node" | "edge" | "group" | "note" | "lane" | "axis" | "grid" | "series" | "decoration" | "handle";
};
/** A circle (equal-radius ellipse). */
export declare const circle: (id: string, role: Role, part: Part, cx: number, cy: number, r: number, paint: Paint) => {
    cx: number;
    cy: number;
    rx: number;
    ry: number;
    paint: Scene.Paint;
    part?: never;
    _tag: "Ellipse";
    id: string;
    role: "label" | "legend" | "title" | "node" | "edge" | "group" | "note" | "lane" | "axis" | "grid" | "series" | "decoration" | "handle";
} | {
    cx: number;
    cy: number;
    rx: number;
    ry: number;
    paint: Scene.Paint;
    part: string;
    _tag: "Ellipse";
    id: string;
    role: "label" | "legend" | "title" | "node" | "edge" | "group" | "note" | "lane" | "axis" | "grid" | "series" | "decoration" | "handle";
};
/** A picture in a box: where it comes from, how it fills the box, where it is cropped to, its corners, and its words. */
export declare const image: (id: string, role: Role, part: Part, [x, y, width, height]: Box, picture: Pick<Scene.Image, "href" | "fit" | "focus" | "radius" | "alt">) => Scene.Image;
/**
 * The marks as one group's (`Scene.Group`): each takes the group's id, and they stay one run in the order given, which
 * a writer draws as one element and which moves, turns, scales and fades as one. The scene takes the group itself in
 * its `groups`; `Scene.group` does both for a scene.
 */
export declare const group: (id: string, marks: ReadonlyArray<Scene.Mark>) => ReadonlyArray<Scene.Mark>;
/** A filled triangular arrowhead pointing along unit vector `(ux, uy)` with tip at `(x, y)`. */
export declare const arrowHead: (id: string, part: Part, role: Role, x: number, y: number, ux: number, uy: number, size: number, fill: string, half?: number) => Scene.Path;
/** Text halo bounds around a measured box positioned at `(x, top)` with `anchor`. */
export declare const textBox: (b: Text.Box, x: number, top: number, anchor: Scene.Text["anchor"], px?: number, py?: number) => Box;
/** Canvas-coloured backing rect and text mark (`[back, label]`). */
export declare const halo: (id: string, part: Part, box: Text.Box, font: Text.Font, at: At, opt?: HaloOpt) => readonly [{
    radius?: number;
    paint?: Scene.Paint;
    x: number;
    y: number;
    width: number;
    height: number;
    part?: never;
    _tag: "Rect";
    id: string;
    role: "label" | "legend" | "title" | "node" | "edge" | "group" | "note" | "lane" | "axis" | "grid" | "series" | "decoration" | "handle";
} | {
    radius?: number;
    paint?: Scene.Paint;
    x: number;
    y: number;
    width: number;
    height: number;
    part: string;
    _tag: "Rect";
    id: string;
    role: "label" | "legend" | "title" | "node" | "edge" | "group" | "note" | "lane" | "axis" | "grid" | "series" | "decoration" | "handle";
}, Scene.Text];
/** Measured optional title mark at `(margin, margin)` and the `y` below it. */
export declare const heading: (measure: Text.Measure, m: Look.Metrics, title: Part, margin: number, maxWidth: number | undefined, gap?: number) => {
    box: Text.Box;
    font: Text.Font;
    mark: Scene.Text;
    top: number;
} | undefined;
type FrameMeta = {
    readonly title?: Part;
    readonly description: string;
    readonly titleGap?: number | undefined;
    readonly titleMaxWidth?: number | undefined;
    readonly points?: Readonly<Record<string, Scene.Point>> | undefined;
    readonly palette?: Readonly<Record<string, Scene.Swatch>> | undefined;
    readonly layout?: ReadonlyArray<Problem.Problem> | undefined;
    readonly fitProblems?: ReadonlyArray<Problem.Problem> | undefined;
};
/** Frames translated marks inside `margin` with an optional wrapped title above. */
export declare const frameScene: (type: string, m: Look.Metrics, measure: Text.Measure, room: number | undefined, margin: number, bounds: {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
}, marks: ReadonlyArray<Scene.Mark>, meta: FrameMeta) => Scene.Scene;
/** Author CSS colours turned into look tints (4.5:1 text / 3:1 line contrast), cached by short hash in `palette`. */
export declare const tinter: (look: Look.Look) => {
    palette: Record<string, Scene.Swatch>;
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
    of: (css: Part, none: string, at: string) => string;
};
/**
 * SVG path data in a unit box (`M`, `L`, `H`, `V`, `C`, `Z`, absolute or relative) as subpaths of flat cubics; a
 * leading `!` strokes only. Read once and kept, a bounded number of paths (`Geometry.parsePath`).
 */
export declare const unitPath: (d: string) => ReadonlyArray<SubPath>;
/**
 * One draw's marks as it paints them, in three layers drawn in order (`under`, `marks`, then `over`: lines under the
 * boxes, a label and its backing over every line), with the boxes labels keep clear of (`blocked`), the groups of
 * marks that move as one, and what painting found (`problems`). Made for one draw (`board`), never shared, so a draw
 * run again starts empty.
 */
export interface Board {
    readonly under: Array<Scene.Mark>;
    readonly marks: Array<Scene.Mark>;
    readonly over: Array<Scene.Mark>;
    readonly blocked: Array<Box>;
    readonly groups: Array<Scene.Group>;
    readonly problems: Array<Problem.Problem>;
}
/** An empty board, for one draw. */
export declare const board: () => Board;
/** A board's marks in the order they are drawn: `under`, `marks`, then `over`. */
export declare const layered: (b: Board) => Array<Scene.Mark>;
/** Says a problem painting found at a part, by its key (`/<key>`), on the board. */
export declare const sayOn: (b: Board, code: Problem.Code, at: string, message: string) => void;
/**
 * A count and the word for what it counts, the one for 1 and the other for any other number, both given as ICU plural
 * messages give them, so no plural is made from its singular: `counted(1, "section", "sections")` is "1 section",
 * `counted(0, "category", "categories")` "0 categories".
 */
export declare const counted: (n: number, one: string, many: string) => string;
/** A count as `counted` takes it: how many, the word for one, the word for any other number. */
export type Count = readonly [n: number, one: string, many: string];
/** What a drawing's description says, in the order `says` says it. */
export interface Says {
    /** The title the drawing shows; absent or empty, the description starts with the kind. */
    readonly title?: string | undefined;
    /** What the drawing is, with no article: "flowchart", "Gantt chart", "entity-relationship diagram". */
    readonly kind: string;
    /** Its counts, said after "of" as a list: "3 steps, 2 lines and 1 group". None: no "of". */
    readonly counts?: ReadonlyArray<Count> | undefined;
    /** What its parts sit in, said after "in": "in 2 sections". */
    readonly within?: Count | undefined;
    /** What else the head says, as given after the counts (", from 2024-01-02 to 2024-02-01"). */
    readonly detail?: string | undefined;
    /** Its parts by name, after a colon: the first `most` of them, the rest counted ("A; B; C; D and 2 more"). */
    readonly items?: ReadonlyArray<string> | undefined;
    /** How many `items` it names, 4 unless given (`Infinity`: all, as a chart says each of its values). */
    readonly most?: number | undefined;
    /** Lines said under the head, each on its own line as given ("- A: bits 0-7"). */
    readonly lines?: ReadonlyArray<string> | undefined;
}
/** A list said as English says one: "a", "a and b", "a, b and c". */
export declare const listed: (words: ReadonlyArray<string>) => string;
/** Parts by the name a reader hears: each one's label, else its id. */
export declare const namesOf: (parts: ReadonlyArray<{
    readonly id: string;
    readonly label?: string | undefined;
}>) => Array<string>;
/**
 * A drawing's description, as every built-in type says it: `<title>: a <kind> of <counts> in <within><detail>:
 * <items>.`, then its `lines`. Untitled, it starts "A <kind>". `says({ title: "Plan", kind: "flowchart", counts:
 * [[3, "step", "steps"], [2, "line", "lines"]], items: ["A", "B", "C"] })` is "Plan: a flowchart of 3 steps and 2
 * lines: A; B; C."
 */
export declare const says: (s: Says) => string;
