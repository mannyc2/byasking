import type * as Look from "@effect-diagram/scene/Look";
import * as Scene from "@effect-diagram/scene/Scene";
import * as Text from "@effect-diagram/text/Text";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import type { DefColour, DefNode } from "./internal/svg/defs.js";
import type { DescribedMark } from "./internal/svg/describe.js";
import type { Options } from "./internal/svg/writer.js";
export { clipNode, fillNode, styledMark } from "./internal/svg/defs.js";
export type { DefColour, DefNode } from "./internal/svg/defs.js";
export type { DescribedMark } from "./internal/svg/describe.js";
export { cssVariable, fontStack, num, safeCssValue, safeText } from "./internal/svg/escape.js";
export { containerRules } from "./internal/svg/style.js";
export type { Options } from "./internal/svg/writer.js";
/** The palette as custom properties for a scheme, for pages that style live views (on `.ed-root` by default). Plain. */
export declare const toCss: (palette: Scene.Scene["palette"], scheme: Look.Scheme, prefix?: string) => string;
/** The SVG text. Plain. */
export declare const write: {
    (options?: Options): (scene: Scene.Scene) => string;
    (scene: Scene.Scene, options?: Options): string;
};
/** The SVG text with every font embedded as `@font-face`, read through the `Fonts` service. */
export declare const writeWithFonts: {
    (options?: Omit<Options, "font">): (scene: Scene.Scene) => Effect.Effect<string, Text.FontError, Text.Fonts>;
    (scene: Scene.Scene, options?: Omit<Options, "font">): Effect.Effect<string, Text.FontError, Text.Fonts>;
};
/**
 * The SVG text standing alone: every font embedded through `Text.Fonts`, and every picture inlined as a data URL,
 * read through `Assets` when the program has one (raster data URLs need none). A picture nothing resolves is a
 * dashed placeholder, and a warning says which and why.
 */
export declare const writeSelfContained: {
    (options?: Omit<Options, "font" | "images">): (scene: Scene.Scene) => Effect.Effect<string, Text.FontError, Text.Fonts>;
    (scene: Scene.Scene, options?: Omit<Options, "font" | "images">): Effect.Effect<string, Text.FontError, Text.Fonts>;
};
/** One element holding a drawing per form range, switched by container queries on its own width. Plain. */
export declare const responsive: (drawings: ReadonlyArray<{
    readonly from: number;
    readonly scene: Scene.Scene;
}>, options?: Options) => string;
/**
 * A mark as the element `write` draws it with: its tag, its geometry and type as attributes, and the paint it is drawn
 * with, a missing picture's in the first quiet ink of `palette` (the scene's). An image's address loads as `write`
 * loads it without `images`: kept when `Scene.safeImageHref` passes it and it names no asset, a placeholder
 * otherwise, so a renderer that maps `asset:` ids maps the mark's `href` first. Plain.
 * @stability unstable
 */
export declare const describeMark: {
    (palette: Scene.Scene["palette"]): (mark: Scene.Mark) => DescribedMark;
    (mark: Scene.Mark, palette: Scene.Scene["palette"]): DescribedMark;
};
/**
 * The filter a mark's effects make (those `defs` defines), on the mark's box and line, as `write` defines it; none
 * when the mark takes none or they draw nothing (`Option.none`). Plain.
 * @stability unstable
 */
export declare const markFilter: {
    (defs: Scene.Defs | undefined): (mark: Scene.Mark) => Option.Option<DefNode>;
    (mark: Scene.Mark, defs: Scene.Defs | undefined): Option.Option<DefNode>;
};
/**
 * The filter a group's effects make (those `defs` defines), on all its run draws at once in the space that holds it,
 * as `write` defines it; none when it takes none or they draw nothing. Plain.
 * @stability unstable
 */
export declare const groupFilter: {
    (defs: Scene.Defs | undefined): (group: Extract<Scene.Nested, {
        readonly _tag: "Group";
    }>) => Option.Option<DefNode>;
    (group: Extract<Scene.Nested, {
        readonly _tag: "Group";
    }>, defs: Scene.Defs | undefined): Option.Option<DefNode>;
};
/**
 * A link's address as the writer writes it, if it is http, https, mailto, tel or relative; none otherwise, and the
 * mark is drawn unlinked. Controls are stripped, spaces kept. Plain.
 * @stability unstable
 */
export declare const safeHref: (href: string) => Option.Option<string>;
/**
 * A definition as text, as `write` writes it in its `<defs>` but for its id; `paint` writes each colour it paints as
 * an attribute (a class, or a style). A renderer that names definitions by what they draw hashes it. Plain.
 * @stability unstable
 */
export declare const writeNode: {
    (paint: (colour: DefColour) => string): (node: DefNode) => string;
    (node: DefNode, paint: (colour: DefColour) => string): string;
};
