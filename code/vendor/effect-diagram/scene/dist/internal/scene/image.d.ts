import type { Box, Image } from "./sceneTypes.js";
/**
 * An image's address if a writer may load it: http(s), a relative path (not `//`), an `asset:` id for an `Assets`
 * service, or base64 PNG, JPEG, WebP, GIF or AVIF data. Never SVG data (it can carry script), another scheme, a bare
 * fragment (`#…` names a part of the page, not a picture), or an address with whitespace, controls, quotes, angle
 * brackets or backslashes.
 */
export declare const safeImageHref: (href: string) => string | undefined;
/** Where an image's picture is drawn. */
export interface Placed {
    /** The picture's rectangle: the box, or, with the picture's own size known, exactly where the fit puts it. */
    readonly rect: Box;
    /** How the picture keeps its shape in `rect` (SVG's `preserveAspectRatio`): `none` when `rect` is exact. */
    readonly aspect: string;
    /** The box the picture is cut to, with the image's round corners: none when it stays inside its box uncut. */
    readonly clip: {
        readonly box: Box;
        readonly radius: number;
    } | undefined;
}
/**
 * Where an image's picture sits in its box, as CSS's `object-fit` and `object-position` put it: the picture's point at
 * the focus meets the box's point at the same shares. Without the picture's own size, the focus goes to the nearest
 * third, and a `cover` crops itself.
 */
export declare const placeImage: (m: Image) => Placed;
