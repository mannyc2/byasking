/**
 * What a drawing on tracks is written with, as sequence, gantt, gitGraph, timeline, journey, event modeling and kanban
 * are (`Track.solve` places their items), on top of kit/Draw's marks:
 *
 * - Forms: `wideNarrow`, the left-to-right and top-to-bottom pair.
 * - Labels measured once (`measurer`, `Measured`, `lineHeight`), set as text marks (`text`) and as the title
 *   (`heading`).
 * - Placing: the author's rules handed to `Track.solve` with the unhonoured and unmet ones reported (`solve`,
 *   `namer`), solved boxes as tuples (`boxOf`), arrows along runs with rounded corners (`arrow`), and a run cut
 *   around what crosses it (`pieces`).
 * - Sections: runs of neighbouring items in one section (`runs`), and sections nothing is in (`unused`).
 * - The scene a drawing returns (`scene`, and `finish` for the `tracks` engine), its marks compiled through the public
 *   `Visual` (`compose`): each part a node at its box, the solver's where it placed the part (`boxesOf`).
 *
 * @since 1.0.0
 */
import * as Problem from "@effect-diagram/doc/Problem";
import * as Layout from "@effect-diagram/layout/Layout";
import * as Track from "@effect-diagram/layout/Track";
import type * as Look from "@effect-diagram/scene/Look";
import * as Scene from "@effect-diagram/scene/Scene";
import type * as Text from "@effect-diagram/text/Text";
import type * as Diagram from "../Diagram.js";
import type * as Fit from "../Fit.js";
import * as Compose from "../internal/kits/compose.js";
import type { Box } from "../internal/kits/dodge.js";
import { type Named } from "../internal/kits/rules.js";
/** Standard LR/TB responsive pair (`wide` then `narrow`, neither tightening). */
export declare const wideNarrow: <M>(needs?: Fit.Form<M>["needs"]) => ReadonlyArray<Fit.Form<M>>;
/** A label measured once: its box and the font it was measured in. */
export interface Measured {
    /** Its box, as the measure gave it. */
    readonly box: Text.Box;
    /** The font it was measured in. */
    readonly font: Text.Font;
}
/** The height of `lines` lines of `font`. */
export declare const lineHeight: (font: Text.Font, lines?: number) => number;
/** Measures `text` in `font`, wrapped at `maxWidth` when given. */
export declare const measurer: (measure: Text.Measure) => (text: string, font: Text.Font, maxWidth?: number) => Measured;
/** The title at the top left, wrapped to the room and pushed to `marks`, and the y under it (the margin if none). */
export declare const heading: (measure: ReturnType<typeof measurer>, m: Look.Metrics, title: string | undefined, [margin, room]: readonly [number, number | undefined], marks: Array<Scene.Mark>) => readonly [Measured | undefined, number];
/** A text mark from a measured label, its first line's top at `top`. */
export declare const text: (id: string, part: string | undefined, role: Scene.Role, m: Measured, at: readonly [number, number], fill?: string, anchor?: Scene.Text["anchor"]) => Scene.Text;
/** Lookup returning a solved Track box shifted by `(ox, oy)` as a `Box` tuple. */
export declare const boxOf: (solved: Track.Solved, ox: number, oy: number) => (id: string) => Box;
/**
 * An arrow along the flat points of a run of straight lines, each corner turned by a quarter of up to `r`, its head at
 * the last point: the line as outline points, stopping at the head, and the head's corners.
 */
export declare const arrow: (m: Look.Metrics, pts: ReadonlyArray<number>, r: number) => readonly [number[], number[]];
/** Pieces of the run `a` to `b` left after cutting out `cuts` (each `[from, to]`), the tiny ones dropped. */
export declare const pieces: (a: number, b: number, cuts: ReadonlyArray<readonly [number, number]>) => Array<readonly [number, number]>;
/**
 * A rule's targets as track names (kit/Draw's `targetsOf`), by each part the drawing names: its collection, its key,
 * its element, and its name in the scene (`tasks/a`).
 */
export declare const namer: (type: string, parts: ReadonlyArray<Named>) => (t: Layout.Targets) => ReadonlyArray<string>;
/**
 * `Track.solve` with the author's rules: targets named by `names`, `Nudge` in em; each rule tracks cannot honour
 * (what `honours` does not list) or could not meet comes back as a problem with a fix that removes it.
 */
export declare const solve: (tracks: Track.Tracks, items: ReadonlyArray<Track.Item>, rules: ReadonlyArray<Layout.Rule>, options: Track.Options & {
    readonly type: string;
    readonly at?: (index: number) => number;
}) => {
    readonly solved: Track.Solved;
    readonly problems: ReadonlyArray<Problem.Problem>;
};
/**
 * A `tracks`-engine scene record, its marks compiled through `Visual` with the solver's boxes (`boxes`, from
 * `boxesOf`); the draw paints it in the look's rules.
 */
export declare const finish: (type: string, ctx: Pick<Diagram.DrawEnv, "width" | "look" | "measure">, size: readonly [number, number], marks: ReadonlyArray<Scene.Mark>, model: {
    readonly title?: string | undefined;
}, description: string, problems: ReadonlyArray<Problem.Problem>, boxes?: Compose.Boxes) => Scene.Scene;
/**
 * A part's box as the solver placed it, from `boxOf`'s placement: the item named by the part (`lineOf` maps a part to
 * its item where the names differ), none for a part no item stands for.
 */
export declare const boxesOf: (solved: Track.Solved, ox: number, oy: number, itemOf?: (part: string) => string) => Compose.Boxes;
/** A drawing's marks compiled through the public `Visual`: each part a node at its box (kit `compose`). */
export declare const compose: (type: string, marks: ReadonlyArray<Scene.Mark>, env: {
    readonly look: Look.Look;
    readonly measure: Text.Measure;
}, boxes?: Compose.Boxes) => ReadonlyArray<Scene.Mark>;
/** Boxes by part, for `finish` and `compose`. */
export type Boxes = Compose.Boxes;
/** Runs of neighbouring items in one section, each with its line (`sections/<id>`, numbered after the first run). */
export declare const runs: (of: ReadonlyArray<string | undefined>) => Array<{
    section: string;
    line: string;
    at: Array<number>;
}>;
/** Each section no item is in: `omitted`, since nothing of it is drawn. */
export declare const unused: (sections: ReadonlyArray<{
    readonly id: string;
    readonly name: string;
}> | undefined, items: ReadonlyArray<{
    readonly section?: string | undefined;
}>) => Array<Problem.Problem>;
/** The scene a drawing returns: the pipeline fits, repaints and lints it. */
export declare const scene: (type: string, [width, height]: readonly [number, number], drawn: ReadonlyArray<Scene.Mark>, more: {
    readonly title?: string | undefined;
    readonly description: string;
    readonly given: number | undefined;
    readonly engine: string;
    readonly problems: ReadonlyArray<Problem.Problem>;
    readonly palette?: Readonly<Record<string, Scene.Swatch>>;
    readonly points?: Readonly<Record<string, Scene.Point>>;
    /** The look and measure the marks compile through `Visual` with. */
    readonly env: Pick<Diagram.DrawEnv, "look" | "measure">;
    /** The boxes a layout placed parts in (`boxesOf`); a part without one sits at its own marks' bounds. */
    readonly boxes?: Compose.Boxes | undefined;
}) => Scene.Scene;
