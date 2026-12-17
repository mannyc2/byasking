/**
 * Colours as CSS writes them: read to red, green, blue and alpha, compared by WCAG 2 contrast and by how far apart
 * they look, made in OKLCH, laid one over another, and an author's colour washed onto a canvas so that what is drawn
 * on it keeps its contrast (lines 3:1, words 4.5:1). Looks build and audit their palettes with these, and a scene's
 * lint checks its text with them.
 *
 * A colour is any CSS colour `rgba` reads: a name, `transparent`, #hex of 3, 4, 6 or 8 digits, `rgb[a]()` or
 * `hsl[a]()`. What does not read is `Option.none()`; the colours this module makes are #rrggbb.
 *
 * @since 1.0.0
 */
import * as Array from "effect/Array";
import * as Option from "effect/Option";
/** The 148 colour names of CSS Color 4, each of which `rgba` reads. */
export declare const names: () => ReadonlyArray<string>;
/** A colour as red, green and blue (0 to 255) and alpha (0 to 1). */
export type Rgba = readonly [r: number, g: number, b: number, a: number];
/**
 * A CSS colour as red, green, blue and alpha; none when it does not read. Besides names, hex, `rgb[a]()` and
 * `hsl[a]()`, it reads `oklab()`, `oklch()` and `color(srgb …)` / `color(display-p3 …)`, clipped into sRGB.
 */
export declare const rgba: (css: string) => Option.Option<Rgba>;
/** An opaque colour as #rrggbb, each channel rounded into 0 to 255 (NaN as 0). */
export declare const hex: (r: number, g: number, b: number) => string;
/**
 * `fg` at `alpha` (clamped to 0 to 1, times its own alpha) over `bg`, as #rrggbb; `fg` as given when that is opaque or
 * when either does not read.
 */
export declare const over: (fg: string, bg: string, alpha?: number) => string;
/** WCAG 2 contrast of two colours, each taken as opaque: 1 to 21; none when one does not read. */
export declare const ratio: (a: string, b: string) => Option.Option<number>;
/** A colour in OKLCH: lightness 0 to 1, chroma, and hue in degrees. */
export declare const oklch: (c: Rgba) => readonly [lightness: number, chroma: number, hue: number];
/**
 * An OKLCH colour (lightness clamped to 0 to 1, chroma to 0 to 0.5) as #rrggbb, mapped into sRGB as CSS Color 4 maps
 * colours (as `toGamut` and `mix` map theirs); #000000 when an input is not finite.
 */
export declare const fromOklch: (L: number, C: number, H: number) => string;
/** How far apart two colours look: their OKLab distance, 0 to about 0.5; none when one does not read. */
export declare const distance: (a: string, b: string) => Option.Option<number>;
/**
 * The strongest wash of `color` over `canvas`, as #rrggbb, on which every colour of `lines` keeps 3:1 and every colour
 * of `words` 4.5:1: its opacity at most `most` (clamped to 0 to 1), stepping down by 0.01. `canvas` as given when no
 * wash keeps them or one of them does not read; a canvas that does not read is taken as white.
 */
export declare const wash: (color: Rgba, canvas: string, lines: ReadonlyArray<string>, words: ReadonlyArray<string>, most: number) => string;
/** A colour in OKLab: lightness 0 to 1, the green–red and blue–yellow axes, and alpha 0 to 1. */
export type Oklab = readonly [L: number, a: number, b: number, alpha: number];
/**
 * How two colours blend (`mix`): in premultiplied OKLab (the default, the space `mixMany` blends any number in), or
 * in OKLCH along the `shorter` (default) or `longer` hue arc; and the gamut the result is mapped into, sRGB
 * (`#rrggbb`, or `rgba()` when not opaque) unless `"p3"` (`color(display-p3 …)`).
 */
export interface MixOptions {
    /** The space they blend in: premultiplied OKLab (the default) or OKLCH. */
    readonly space?: "oklab" | "oklch" | undefined;
    /** In OKLCH, the way round the hue circle: the `shorter` arc (the default) or the `longer`. */
    readonly hue?: "shorter" | "longer" | undefined;
    /** The gamut the result is mapped into and written for: `srgb` (the default) or `p3`. */
    readonly gamut?: "srgb" | "p3" | undefined;
}
/** A colour as OKLab with its alpha (each channel read from 0 to 255, alpha from 0 to 1). */
export declare const oklab: (c: Rgba) => Oklab;
/**
 * An OKLab colour as CSS, mapped into sRGB as CSS Color 4 maps it (its chroma reduced until it shows): `#rrggbb`
 * when opaque (alpha 1 unless given), `rgba()` otherwise; `#000000` when an input is not finite.
 */
export declare const fromOklab: (L: number, a: number, b: number, alpha?: number) => string;
/**
 * The blend of any number of colours, each by its weight (scaled to sum to one), in premultiplied OKLab, mapped into
 * the gamut (sRGB unless given). Two colours blend exactly as `mix` blends them in OKLab, so a blend stays continuous
 * as a third weight leaves zero. None when a colour does not read, the counts differ, or the weights do not sum above
 * zero.
 */
export declare const mixMany: (colors: Array.NonEmptyReadonlyArray<string>, weights: ReadonlyArray<number>, options?: {
    readonly gamut?: "srgb" | "p3" | undefined;
}) => Option.Option<string>;
/**
 * Two colours blended at `t` (0 is `from`, 1 is `to`): in premultiplied OKLab unless `space` is `"oklch"`, mapped into
 * the gamut (sRGB unless given). Subject first, or piped from `from`. None when either does not read.
 */
export declare const mix: {
    (to: string, t: number, options?: MixOptions): (from: string) => Option.Option<string>;
    (from: string, to: string, t: number, options?: MixOptions): Option.Option<string>;
};
/**
 * A colour mapped into a gamut (sRGB unless `"p3"`) as CSS Color 4 maps it: inside it, as it is; otherwise its OKLCH
 * chroma reduced by binary search until clipping it moves it less than a just-noticeable difference (ΔE_OK 0.02).
 * None when it does not read.
 */
export declare const toGamut: (color: string, gamut?: "srgb" | "p3") => Option.Option<string>;
/** A colour this module reads as OKLab with its alpha, nothing clipped (unlike `oklab` of `rgba`); none when not. */
export declare const toOklab: (color: string) => Option.Option<Oklab>;
