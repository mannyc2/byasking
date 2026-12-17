import * as Look from "@effect-diagram/scene/Look";
import type * as Scene from "@effect-diagram/scene/Scene";
/** A CSS colour the drawing can paint, or undefined. */
export declare const cssColor: (c: string | undefined) => string | undefined;
/**
 * A series' colour, which every mark of it takes (a line, its wash and dots, its legend swatch, a sankey's bands): a
 * look rule's (a bar's fill, a line's stroke, else the other), else the model's own, else the look's (`fallback`).
 */
export declare const colourOf: (kind: "bar" | "line", st: Look.Style, own?: string, fallback?: string) => string;
/** Slice colours: the Okabe-Ito order, blue first. */
export declare const SLICES: string[];
/** What a chart paints with in one look: contrast between colours, series colours, outlines and label colours. */
export interface Paints {
    /** The scheme where two colours (tokens or CSS) are closest in contrast: the lowest ratio, Infinity when unknown. */
    readonly worst: (a: string, b: string) => {
        readonly ratio: number;
        readonly scheme: string;
    };
    /** The lowest contrast ratio of two colours across the look's schemes (`worst`'s ratio). */
    readonly ratio: (a: string, b: string) => number;
    /** Colours for series; lines take only colours that pass 3:1 on the canvas in every scheme. */
    readonly series: (kinds: ReadonlyArray<"bar" | "line">) => ReadonlyArray<{
        readonly colour: string;
        readonly dash?: ReadonlyArray<number> | undefined;
    }>;
    /** A fill under 3:1 on the canvas takes a 1 px edge outline (r11). */
    readonly outline: (fill: string) => Scene.Paint;
    /**
     * A label's colour on `fill`: the first of the look's text colours that passes 4.5:1 on it in every scheme, else a
     * swatch of the first that does in each scheme, black and white after the look's, named as the lint's `legible` names
     * its own. A token either way, never a literal colour, which the paint would take for an author's.
     */
    readonly onFill: (fill: string) => readonly [token: string, swatch?: Scene.Swatch];
}
/** A look's paints. Ratios and label colours are worked out once per look, which is a value, and kept. */
export declare const paints: (look: Look.Look) => Paints;
