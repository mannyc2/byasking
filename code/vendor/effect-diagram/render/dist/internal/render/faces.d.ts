/**
 * The faces a rasterizer is handed beside the SVG: each face the scene's text names, inlined once through
 * `Text.Fonts`, kept where resvg reads it (TrueType, OpenType). `Png.write` and `Frames` hand them over as bytes, so
 * the SVG they write embeds none.
 */
import type * as Scene from "@effect-diagram/scene/Scene";
import * as Text from "@effect-diagram/text/Text";
import * as Effect from "effect/Effect";
import * as Equal from "effect/Equal";
import * as Hash from "effect/Hash";
/** A face's key: its family, weight and style. */
export declare const fontKey: (font: Text.Font) => string;
/** Each face a scene's text names, once, into `into`. */
export declare const fontsInto: (into: Map<string, Text.Font>, scene: Scene.Scene) => void;
/** The faces' files resvg reads (TrueType, OpenType), each inlined once through `Text.Fonts`. */
export declare const facesOf: (fonts: Iterable<Text.Font>) => Effect.Effect<ReadonlyArray<Uint8Array>, Text.FontError, Text.Fonts>;
/**
 * Some faces, equal to others by their bytes: the key `layerNative` keeps their files under. The digest is only the
 * hash: two sets whose digests collide are told apart by their bytes.
 */
export declare class FontSet implements Equal.Equal {
    readonly fonts: ReadonlyArray<Uint8Array>;
    readonly digest: string;
    constructor(fonts: ReadonlyArray<Uint8Array>);
    [Equal.symbol](that: Equal.Equal): boolean;
    [Hash.symbol](): number;
}
