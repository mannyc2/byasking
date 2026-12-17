import type * as Scene from "@effect-diagram/scene/Scene";
import type { DefNode, Noise } from "./defs.js";
export type Palette = Scene.Scene["palette"];
/**
 * A drawing's palette and rules, and each colour's class by property (`fill`, `stroke`), each found once; a fill
 * that names a gradient or a pattern finds its definition's class there. With literal colours, the maps hold each
 * colour's value instead (a fill naming a gradient or a pattern, its `url()`), and there are no rules.
 */
export interface Writer extends Readonly<Record<"fill" | "stroke", Map<string, string>>> {
    readonly palette: Palette;
    readonly rules: Map<string, string>;
    /** An image's address as written, none for a placeholder. */
    readonly load: (href: string) => string | undefined;
    /** The scene's gradients, patterns and effects. */
    readonly defs: Scene.Defs | undefined;
    /** Colours as their values (`colorMode: "literal"`), in the dark scheme's when `dark`. */
    readonly literal: boolean;
    readonly dark: boolean;
    /** The tile grain repeats, when the writer was given tiles. */
    readonly noise: Noise | undefined;
    /** What the drawing defines, made when it first defines something. */
    fx: Fx | undefined;
}
/** What a drawing defines, each written once in its `<defs>`: by what it is, the hash its id takes. */
export interface Fx {
    readonly ids: Map<string, string>;
    readonly taken: Set<string>;
    readonly out: Array<string>;
    /** Each stop's and flood's colour class, by property and colour. */
    readonly colours: Map<string, string>;
}
/** Stands for the id prefix until the drawing's hash is known; control characters never reach the output. */
export declare const PREFIX = "\u0001";
/** Stands for the id prefix as a class name takes it, with no `.`, in the class a gradient's or pattern's fill takes. */
export declare const CLASS = "\u0002";
/** A colour as a class, each found once. */
export declare const paintClass: (w: Writer, property: "fill" | "stroke", value: string | undefined) => string;
/** A colour as its value, each found once (a fill naming a gradient or a pattern, its `url()`); `""` for none. */
export declare const paintValue: (w: Writer, property: "fill" | "stroke", value: string | undefined) => string;
export declare const newFx: () => Fx;
/** A definition written once in the drawing's `<defs>`: the hash its id takes, of what it is. */
export declare const define: (w: Writer, n: DefNode) => string;
/** What `define` wrote, as `filter`, `clip-path` or `fill` names it: written as it is, as `attr` would drop the prefix. */
export declare const url: (h: string) => string;
/**
 * Each gradient and pattern as the class a fill naming it takes (with literal colours, the `url()` itself), so a
 * mark's paint finds it as it finds a colour.
 */
export declare const defineFills: (w: Writer) => void;
/**
 * Grain's tiles, each defined once in the drawing's `<defs>` as the image a filter repeats (`#id`), from the
 * addresses `tile` gives; none, and the noise computed, where it gives none or a refused one.
 */
export declare const tilesOf: (tile: (size: number, seed: number) => string | undefined, add: (def: string) => void) => Noise;
