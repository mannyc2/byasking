import type * as Scene from "../scene/sceneTypes.js";
import type * as Look from "./lookTypes.js";
/** Shapes and line ends every drawing knows without path data. */
export declare const NATIVE_SHAPES: ReadonlyArray<string>;
/** Line ends every drawing knows without path data. */
export declare const NATIVE_MARKERS: ReadonlyArray<string>;
export declare const dash: {
    reply: string;
    deadEnd: string;
};
/**
 * The effects every built-in look defines: two soft shadows, a hard one in the ink's colour, a sticker's white
 * outline with its own shadow, a glow in the accent, and paper grain.
 */
export declare const effects: Readonly<Record<string, Scene.EffectDef>>;
/** The designed default (r11's tokens), light and dark. */
export declare const standard: Look.Look;
/** Print and e-ink: greys eight steps apart in lightness, and fills hatched with straight strokes. Light only. */
export declare const print: Look.Look;
/** High contrast: 7:1 text, black or white lines a step heavier, and no tints. */
export declare const contrast: Look.Look;
/** Mermaid's default theme (#ececff nodes, #9370db borders, #333 lines and text, #ffffde clusters). Light only. */
export declare const mermaid: Look.Look;
