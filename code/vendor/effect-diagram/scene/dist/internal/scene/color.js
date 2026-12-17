/**
 * Colour as the eye compares it, plain: sRGB (and Display P3) to OKLab and back, OKLCH, the CSS Color 4 gamut map
 * (chroma reduced by binary search until the clipped colour is within a just-noticeable difference), and blends of
 * any number of colours in premultiplied OKLab. Channels here are linear-light or OKLab numbers; Color.ts reads and
 * writes CSS. No Schema and no Effect.
 */
import * as Number from "effect/Number";
/** The sRGB transfer, encoded 0 to 1 to linear light (it also serves Display P3). */
export const toLinear = (v) => {
    const s = Math.sign(v);
    const x = Math.abs(v);
    return s * (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
};
/** Linear light back to the sRGB transfer's 0 to 1. */
export const toEncoded = (v) => {
    const s = Math.sign(v);
    const x = Math.abs(v);
    return s * (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055);
};
/** Linear sRGB as OKLab (Ottosson's matrices). */
export const labOfLinear = (r, g, b) => {
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [
        0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
        1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
        0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
    ];
};
/** OKLab as linear sRGB, unclipped. */
export const linearOfLab = (L, a, b) => {
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
    const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
    const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
    return [
        4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
        -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
        -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s
    ];
};
// dprint-ignore: the two 3 by 3 maps between linear sRGB and linear Display P3 (both D65)
const P3_OF_SRGB = [0.8224621, 0.177538, 0, 0.0331941, 0.9668058, 0, 0.0170827, 0.0723974, 0.9105199];
// dprint-ignore: its inverse
const SRGB_OF_P3 = [1.2249401, -0.2249404, 0, -0.0420569, 1.0420571, 0, -0.0196376, -0.0786361, 1.0982735];
const apply = (m, [r, g, b]) => [
    (m[0] ?? 0) * r + (m[1] ?? 0) * g + (m[2] ?? 0) * b,
    (m[3] ?? 0) * r + (m[4] ?? 0) * g + (m[5] ?? 0) * b,
    (m[6] ?? 0) * r + (m[7] ?? 0) * g + (m[8] ?? 0) * b
];
/** OKLab as a gamut's encoded channels, 0 to 1 when inside it, unclipped. */
export const encodedOfLab = (lab, gamut) => {
    const linear = linearOfLab(lab[0], lab[1], lab[2]);
    const [r, g, b] = gamut === "p3" ? apply(P3_OF_SRGB, linear) : linear;
    return [toEncoded(r), toEncoded(g), toEncoded(b)];
};
/** A gamut's encoded channels as OKLab. */
export const labOfEncoded = (rgb, gamut) => {
    const lin = [toLinear(rgb[0]), toLinear(rgb[1]), toLinear(rgb[2])];
    const [r, g, b] = gamut === "p3" ? apply(SRGB_OF_P3, lin) : lin;
    return labOfLinear(r, g, b);
};
/** OKLab as OKLCH: lightness, chroma and hue in degrees, 0 to 360. */
export const lchOfLab = ([L, a, b]) => [
    L,
    Math.hypot(a, b),
    ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360
];
/** OKLCH as OKLab. */
export const labOfLch = (L, C, H) => {
    const rad = (H * Math.PI) / 180;
    return [L, C * Math.cos(rad), C * Math.sin(rad)];
};
/** The OKLab distance between two colours: ΔE_OK. */
export const deltaE = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
const EDGE = 1e-6;
const within = (v) => Number.between(v, { minimum: -EDGE, maximum: 1 + EDGE });
const inside = (rgb) => within(rgb[0]) && within(rgb[1]) && within(rgb[2]);
const clip = (rgb) => [
    Number.clamp(rgb[0], { minimum: 0, maximum: 1 }),
    Number.clamp(rgb[1], { minimum: 0, maximum: 1 }),
    Number.clamp(rgb[2], { minimum: 0, maximum: 1 })
];
/** The just-noticeable difference CSS Color 4 maps to, and how fine the chroma search goes. */
const JND = 0.02;
const EPSILON = 0.0001;
/**
 * CSS Color 4's gamut map: a colour inside the gamut as it is; one with lightness at or past an end as white or
 * black; any other with its OKLCH chroma reduced by binary search until clipping it moves it less than a
 * just-noticeable difference, then clipped. Encoded channels, each 0 to 1.
 */
export const mapToGamut = (lab, gamut) => {
    const [L, C, H] = lchOfLab(lab);
    if (!(globalThis.Number.isFinite(L) && globalThis.Number.isFinite(C) && globalThis.Number.isFinite(H))) {
        return [0, 0, 0];
    }
    if (L >= 1)
        return [1, 1, 1];
    if (L <= 0)
        return [0, 0, 0];
    const origin = encodedOfLab(lab, gamut);
    if (inside(origin))
        return clip(origin);
    const at = (chroma) => labOfLch(L, chroma, H);
    let clipped = clip(origin);
    if (deltaE(labOfEncoded(clipped, gamut), lab) < JND)
        return clipped;
    let low = 0;
    let high = C;
    let lowInside = true;
    while (high - low > EPSILON) {
        const chroma = (low + high) / 2;
        const current = at(chroma);
        const encoded = encodedOfLab(current, gamut);
        if (lowInside && inside(encoded)) {
            low = chroma;
            continue;
        }
        clipped = clip(encoded);
        const e = deltaE(labOfEncoded(clipped, gamut), current);
        if (e < JND) {
            if (JND - e < EPSILON)
                return clipped;
            lowInside = false;
            low = chroma;
        }
        else {
            high = chroma;
        }
    }
    return clipped;
};
/**
 * The barycentric blend of colours in premultiplied OKLab: weights scaled to sum to one, each colour's lightness and
 * axes taken at its alpha, the sums divided by the blended alpha. Undefined when the weights do not sum above zero, a
 * weight is not finite, or the counts differ.
 */
export const blend = (colours, weights) => {
    if (colours.length === 0 || colours.length !== weights.length)
        return undefined;
    let total = 0;
    for (const w of weights) {
        if (!globalThis.Number.isFinite(w))
            return undefined;
        total += w;
    }
    if (!(total > 0))
        return undefined;
    let L = 0;
    let a = 0;
    let b = 0;
    let alpha = 0;
    for (let i = 0; i < colours.length; i++) {
        const c = colours[i];
        const w = (weights[i] ?? 0) / total;
        if (c === undefined)
            return undefined;
        const k = w * c.alpha;
        L += k * c.lab[0];
        a += k * c.lab[1];
        b += k * c.lab[2];
        alpha += k;
    }
    const kept = Number.clamp(alpha, { minimum: 0, maximum: 1 });
    if (alpha <= 0)
        return { lab: [0, 0, 0], alpha: 0 };
    return { lab: [L / alpha, a / alpha, b / alpha], alpha: kept };
};
/**
 * Two colours blended in premultiplied OKLCH at `t`: lightness and chroma taken at their alphas, hue along the
 * shorter or longer arc (a colour without chroma takes the other's hue).
 */
export const blendLch = (from, to, t, arc) => {
    const p = lchOfLab(from.lab);
    const q = lchOfLab(to.lab);
    const grey = 1e-4;
    const [h0, h1] = p[1] < grey ? [q[2], q[2]] : q[1] < grey ? [p[2], p[2]] : [p[2], q[2]];
    let d = h1 - h0;
    if (arc === "shorter") {
        if (d > 180)
            d -= 360;
        else if (d < -180)
            d += 360;
    }
    else if (d > 0 && d < 180)
        d -= 360;
    else if (d > -180 && d <= 0)
        d += 360;
    const alpha = from.alpha + (to.alpha - from.alpha) * t;
    const pre = (v0, v1) => v0 * from.alpha + (v1 * to.alpha - v0 * from.alpha) * t;
    const [L, C] = alpha > 0 ? [pre(p[0], q[0]) / alpha, pre(p[1], q[1]) / alpha] : [0, 0];
    return {
        lab: labOfLch(L, Number.max(C, 0), (((h0 + d * t) % 360) + 360) % 360),
        alpha: Number.clamp(alpha, { minimum: 0, maximum: 1 })
    };
};
