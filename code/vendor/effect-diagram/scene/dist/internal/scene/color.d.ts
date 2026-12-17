/** Red, green and blue, 0 to 1, in a space's own (gamma-encoded) numbers. */
export type Rgb = readonly [r: number, g: number, b: number];
/** OKLab: lightness 0 to 1, then the green–red and blue–yellow axes. */
export type Lab = readonly [L: number, a: number, b: number];
/** The spaces a colour can be mapped into. */
export type Gamut = "srgb" | "p3";
/** The sRGB transfer, encoded 0 to 1 to linear light (it also serves Display P3). */
export declare const toLinear: (v: number) => number;
/** Linear light back to the sRGB transfer's 0 to 1. */
export declare const toEncoded: (v: number) => number;
/** Linear sRGB as OKLab (Ottosson's matrices). */
export declare const labOfLinear: (r: number, g: number, b: number) => Lab;
/** OKLab as linear sRGB, unclipped. */
export declare const linearOfLab: (L: number, a: number, b: number) => Rgb;
/** OKLab as a gamut's encoded channels, 0 to 1 when inside it, unclipped. */
export declare const encodedOfLab: (lab: Lab, gamut: Gamut) => Rgb;
/** A gamut's encoded channels as OKLab. */
export declare const labOfEncoded: (rgb: Rgb, gamut: Gamut) => Lab;
/** OKLab as OKLCH: lightness, chroma and hue in degrees, 0 to 360. */
export declare const lchOfLab: ([L, a, b]: Lab) => readonly [number, number, number];
/** OKLCH as OKLab. */
export declare const labOfLch: (L: number, C: number, H: number) => Lab;
/** The OKLab distance between two colours: ΔE_OK. */
export declare const deltaE: (p: Lab, q: Lab) => number;
/**
 * CSS Color 4's gamut map: a colour inside the gamut as it is; one with lightness at or past an end as white or
 * black; any other with its OKLCH chroma reduced by binary search until clipping it moves it less than a
 * just-noticeable difference, then clipped. Encoded channels, each 0 to 1.
 */
export declare const mapToGamut: (lab: Lab, gamut: Gamut) => Rgb;
/** One colour of a blend: its OKLab and its alpha. */
export interface Weighted {
    readonly lab: Lab;
    readonly alpha: number;
}
/**
 * The barycentric blend of colours in premultiplied OKLab: weights scaled to sum to one, each colour's lightness and
 * axes taken at its alpha, the sums divided by the blended alpha. Undefined when the weights do not sum above zero, a
 * weight is not finite, or the counts differ.
 */
export declare const blend: (colours: ReadonlyArray<Weighted>, weights: ReadonlyArray<number>) => Weighted | undefined;
/**
 * Two colours blended in premultiplied OKLCH at `t`: lightness and chroma taken at their alphas, hue along the
 * shorter or longer arc (a colour without chroma takes the other's hue).
 */
export declare const blendLch: (from: Weighted, to: Weighted, t: number, arc: "shorter" | "longer") => Weighted;
