import type * as Look from "@effect-diagram/scene/Look";
import * as Scene from "@effect-diagram/scene/Scene";
import * as Text from "@effect-diagram/text/Text";
export interface Options {
    readonly scheme?: Look.Scheme | undefined;
    /**
     * How the font travels: `"link"` (`@font-face` pointing at each font's `src`), `"none"`, or font data the page
     * imports itself (`effect-diagram/fonts/geist`), embedded so that only pages that embed pay for its bytes.
     * Default: `"link"` when the scene's font has a URL, otherwise `"none"`.
     */
    readonly font?: "link" | "none" | Text.FontFace | ReadonlyArray<Text.FontFace> | undefined;
    /** Width attribute: the scene's width (default), `"100%"` with a viewBox, or none. */
    readonly size?: "natural" | "fill" | "none" | undefined;
    /**
     * A prefix for ids, so several drawings share a page. Default: a short hash of the scene (deterministic). Drawing
     * the same scene twice on one page needs an `idPrefix` per copy; DiagramView and the docs pass one.
     */
    readonly idPrefix?: string | undefined;
    /**
     * Each image's address as written, or none for a dashed placeholder; what it gives must still pass
     * `Scene.safeImageHref` and name no asset. By default an address is written as it is; a page may map `asset:` ids
     * to its own URLs here.
     */
    readonly images?: ((href: string) => string | undefined) | undefined;
    /**
     * What shows behind the marks: the palette's `"canvas"` (the default; none when the palette has no canvas),
     * nothing (`"transparent"`, for a picture with an alpha channel), or a token or a CSS colour.
     */
    readonly background?: "canvas" | "transparent" | (string & {}) | undefined;
    /**
     * How colours are written: as classes that read the palette's custom properties (`"variables"`, the default, so a
     * page can rebrand without redrawing), or as the scheme's values in each element's attributes (`"literal"`), for
     * renderers that read no custom properties (resvg). Literal colours take one scheme: `"dark"`'s or the light one.
     */
    readonly colorMode?: "variables" | "literal" | undefined;
    /**
     * A seamless tile of the noise grain of `size` and `seed` draws, as an image address (a data URL): grain then
     * repeats the tile instead of computing its noise in the filter, which is cheaper for a renderer that draws many
     * frames. `Frames` makes each tile once per video.
     */
    readonly noise?: ((size: number, seed: number) => string | undefined) | undefined;
}
export declare const writeSvg: (scene: Scene.Scene, options: Options, suffix: string) => string;
