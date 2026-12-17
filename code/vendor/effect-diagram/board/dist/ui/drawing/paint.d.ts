import * as Svg from "@effect-diagram/render/Svg";
import type * as Look from "@effect-diagram/scene/Look";
import type * as Scene from "@effect-diagram/scene/Scene";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";
/**
 * A view's paints: its palette in a scheme, the scene's definitions, and what the view defines for its `<defs>`.
 * @stability experimental
 */
export interface Paints {
    readonly palette: Scene.Scene["palette"];
    readonly scheme: Look.Scheme;
    /** The scene's gradients, patterns and effects. */
    readonly defs?: Scene.Defs | undefined;
    /** What the view defines, by id, for its `<defs>`. */
    readonly defined?: Map<string, Svg.DefNode> | undefined;
    /** Each gradient's and pattern's `url()`, by the name a fill gives it. */
    readonly fills?: ReadonlyMap<string, string> | undefined;
}
/**
 * A token through its variable, the scheme's safe colour the fallback; `auto`/`attribute` use `light-dark()`.
 * @stability experimental
 */
export declare const colour: (p: Paints, token: string, s: Scene.Swatch) => string;
/**
 * A token's swatch in the view's palette; none for a name the palette lacks.
 * @stability experimental
 */
export declare const paletteOf: (p: Paints, k: string | undefined) => Scene.Swatch | undefined;
/**
 * A mark's paint: tokens inline, safe literals as attributes, matching `Svg.ts` validation (#17).
 * @stability experimental
 */
export declare const paintOf: (p: Paints, m: Scene.Mark, fill: string | undefined, fade: number) => {
    style: string | undefined;
    fill: string | undefined;
    stroke: string | undefined;
    "stroke-width": string | undefined;
    "stroke-dasharray": string | undefined;
    "stroke-dashoffset": string | undefined;
    "stroke-linecap": "butt" | "round" | "square" | undefined;
    opacity: string | undefined;
    transform: string | undefined;
};
export declare const matrix: (t: Scene.Matrix) => string;
/**
 * A definition the view writes once in its `<defs>`: its id. Ids on a page are shared by every view on it, so each
 * is a hash of what it draws, its colours resolved: two views share one only where it draws the same.
 * @stability experimental
 */
export declare const defineIn: (p: Paints, n: Svg.DefNode) => string;
/**
 * A scene's paints: its palette in a scheme, and each gradient and pattern defined, by the name a fill gives it.
 * @stability experimental
 */
export declare const paintsOf: (scene: Scene.Scene, scheme: Look.Scheme) => Paints;
/**
 * A definition as an element, its colours inline.
 * @stability experimental
 */
export declare const defElement: <Msg>(h: Html.H<Msg>, p: Paints, n: Svg.DefNode, id?: string) => View.ContainerBuilder<Msg>;
/**
 * What is drawn, inside its filter and its blend when it takes either.
 * @stability experimental
 */
export declare const wrapIn: <Msg>(h: Html.H<Msg>, p: Paints, inner: View.Content<Msg>, filter: Svg.DefNode | undefined, blend: Scene.BlendMode | undefined) => Html.SvgElement<Msg, never, SVGGElement, "g"> | undefined;
/**
 * A mark cut to its clip, with its effects and blend, as `Svg.ts` draws it: the clip inside its map, the effects and
 * the blend outside it; none when it takes none of them. `el` is the mark, drawn without its map when it is cut.
 * @stability experimental
 */
export declare const styledOf: <Msg>(h: Html.H<Msg>, p: Paints, m: Scene.Mark, el: View.Content<Msg>) => Html.SvgElement<Msg, never, SVGGElement, "g"> | undefined;
