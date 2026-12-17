import * as Scene from "@effect-diagram/scene/Scene";
import * as Option from "effect/Option";
type Mark = Scene.Mark;
/** The colour space a blend takes: premultiplied OKLab, or (two-way only) OKLCH the shorter or longer way round. */
export type Space = "oklab" | "oklch-shorter" | "oklch-longer";
/** How a text keeps its contrast while it blends: `hold` keeps the more legible colour, `crossfade` fades the two. */
export interface Contrast {
    readonly min: number;
    readonly policy: "hold" | "crossfade";
}
/** Whether a paint value is a colour to blend: it reads as one and names none of the palettes' tokens. */
export declare const isLiteral: (v: string | undefined, tokens: (k: string) => boolean) => v is string;
/** Colours blended by weight in `space` (OKLCH only for two); none when one does not read. */
export declare const mixColors: (colors: ReadonlyArray<string>, weights: ReadonlyArray<number>, space?: Space) => Option.Option<string>;
/**
 * How a blend reads paint: what names a palette token, a value's swatch in a state's palette and in the blend's (a
 * mix's, a token's, a written colour's own; none for a value that reads as no colour), and a mix's token.
 */
export interface Paints {
    readonly isToken: (k: string) => boolean;
    readonly swatchIn: (state: number, value: string) => Scene.Swatch | undefined;
    readonly swatchOf: (value: string) => Scene.Swatch | undefined;
    readonly tokenOf: (swatch: Scene.Swatch) => string;
}
/**
 * The paints of a blend of `states`, whose palettes merge to `palette`. A written colour's swatch is itself in both
 * palettes. A swatch mixed from tokens goes in `mixes` under a token named by a short hash of its colours
 * (`mix-1x2y3z`), so it travels as any token does, light and dark; a name a palette holds for another is passed over.
 */
export declare const paintsOf: (states: ReadonlyArray<Scene.Scene>, palette: Scene.Scene["palette"], mixes: Map<string, Scene.Swatch>) => Paints;
/**
 * Colours some of which name palette tokens, mixed by weight as each palette reads them: each value's swatch (a
 * token's in the palette of the state that paints with it, a written colour's its own) mixed light and dark apart,
 * under a token of the mix. None where a value reads as neither, or every one reads alike.
 */
export declare const tokenMix: (values: ReadonlyArray<string | undefined>, states: ReadonlyArray<number>, weights: ReadonlyArray<number>, paints: Paints, space: Space | undefined) => string | undefined;
/**
 * The fill of the shape a text stands on: the nearest earlier shape whose fill is a written colour or a palette token
 * and whose box holds the text's middle.
 */
export declare const background: (marks: ReadonlyArray<Mark>, i: number, tokens: (k: string) => boolean) => string | undefined;
/** The contrast of two colours, 1 when either does not read. */
export declare const ratio: (a: string, b: string) => number;
/** The contrast of a text in `colour` at `opacity` on `bg`: its colour as drawn over the fill, against the fill. */
export declare const seen: (colour: string, bg: string, opacity: number) => number;
/** A value as the blend draws state `state`'s: itself, or a token of its swatch where the blend's palette reads it apart. */
export declare const drawnAs: (paints: Paints, state: number, value: string) => string;
/**
 * A text the guard keeps legible: the colours it blends from, by weight, and the least contrast it may fall to in the
 * light palette and in the dark.
 */
export interface Guarded {
    readonly colours: ReadonlyArray<readonly [string, number]>;
    /**
     * In each palette, `min`, or the lowest of the ends' own contrasts there when one is under it: the guard never pops
     * a text at an end.
     */
    readonly floor: {
        readonly light: number;
        readonly dark: number;
    };
}
/**
 * The floor of a text whose ends stand at contrasts `ends` (none when an end has no written fill under it): `min`,
 * or the lowest end's when that is under it.
 */
export declare const floorOf: (min: number, ends: ReadonlyArray<number>) => number;
/** Names under none of `taken`: `id~1`, `id~2` and on, each the first no mark has and none given before it. */
export declare const namer: (taken: Set<string>) => (id: string) => string;
/**
 * Texts kept legible: each guarded text whose blended colour, drawn at its opacity, falls under its floor against the
 * fill under it, in the light palette or the dark (a palette token, a mix's too, the fill's as the text's, read as each
 * palette reads it; a value that reads as no colour stands at 1), is taken toward black or white just far enough to stand at the floor, in each palette apart,
 * under a token of the two where they differ (`hold`); or, when it blends between colours that differ, is drawn once
 * in each of them, faded by its weight, each after the first under a name no mark has, `id~1` and on (`crossfade`).
 */
export declare const guard: (marks: ReadonlyArray<Mark>, texts: ReadonlyMap<string, Guarded>, contrast: Contrast, paints: Pick<Paints, "isToken" | "swatchOf" | "tokenOf">) => ReadonlyArray<Mark>;
export {};
