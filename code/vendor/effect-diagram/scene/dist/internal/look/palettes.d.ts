/**
 * A look's colours: a token's colour in a palette (`accent`, `categorical.3`) and its swatch in a look, the schemes a
 * look has, and an author's colour as the strongest wash in each that keeps the look's lines and words readable.
 * No Schema and no Effect.
 */
import * as Problem from "@effect-diagram/doc/Problem";
import type * as Scene from "../scene/sceneTypes.js";
import type * as Look from "./lookTypes.js";
type Palette = Look.Palette;
/**
 * A token's colour in a palette: `accent`, `categorical.3`; undefined when the palette names none. The categorical
 * colours cycle, as a draw names up to eight (`categorical.7`) and an override may give fewer.
 */
export declare const colorOf: (palette: Palette | undefined, token: string) => string | undefined;
/** A token's swatch in a look, or undefined when the look names no such colour. */
export declare const swatchOf: (look: Look.Look, token: string) => Scene.Swatch | undefined;
export declare const schemesOf: (look: Look.Look) => ReadonlyArray<readonly ["light" | "dark", Palette]>;
interface Tinted {
    readonly swatch: Scene.Swatch;
    readonly problems: ReadonlyArray<Problem.Problem>;
}
/** An author's colour as the strongest wash, per scheme, that keeps the look's lines at 3:1 and words at 4.5:1. */
export declare const tint: (look: Look.Look, css: string) => Tinted;
export {};
