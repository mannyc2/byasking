import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Schema from "effect/Schema";
import type * as T from "./internal/scene/textTypes.js";
import type { Measure, Run, Table } from "./internal/scene/textTypes.js";
export type { Box, FontFace, Measure, Run, Table } from "./internal/scene/textTypes.js";
/** A font as data, as a text mark and a look's metrics carry it: `family` and `size` required, the rest optional. */
export declare const Font: Schema.Struct<{
    readonly family: Schema.String;
    readonly size: Schema.Finite;
    readonly weight: Schema.optionalKey<Schema.Finite>;
    readonly style: Schema.optionalKey<Schema.Literals<readonly ["normal", "italic"]>>;
    readonly lineHeight: Schema.optionalKey<Schema.Finite>;
    readonly src: Schema.optionalKey<Schema.String>;
}>;
/**
 * A font: family, size in px, weight, style, line height as a multiple of size, and its file. An interface of its own,
 * not an alias of the internal one, so that a type inferred in another package (`kit/Draw`'s fonts) names it
 * `Text.Font`: the declarations of `@effect-diagram/*` can't name another package's `internal/`.
 */
export interface Font extends T.Font {
}
declare const FontError_base: Schema.Class<FontError, Schema.TaggedStruct<"FontError", {
    readonly family: Schema.String;
    readonly reason: Schema.String;
}>, import("effect/Cause").YieldableError & {
    readonly "~effect-diagram/text/FontError": unique symbol;
}>;
export declare class FontError extends /*#__PURE__*/ FontError_base {
}
declare const Fonts_base: Context.ServiceClass<Fonts, "effect-diagram/Text/Fonts", {
    readonly table: (font: Font) => Effect.Effect<Table, FontError>;
    /** The font with its file inlined as a data URL, for self-contained SVG and PNG. */
    readonly inline: (font: Font) => Effect.Effect<Font, FontError>;
}>;
/** Font files and their tables. */
export declare class Fonts extends /*#__PURE__*/ Fonts_base {
}
declare const TextMetrics_base: Context.ServiceClass<TextMetrics, "effect-diagram/Text/TextMetrics", {
    readonly prepare: (fonts: ReadonlyArray<Font>) => Effect.Effect<Measure, FontError>;
}>;
/** Prepares a `Measure` for the fonts a draw will use. */
export declare class TextMetrics extends /*#__PURE__*/ TextMetrics_base {
}
/** The default face's tables, bundled: what `layerBuiltin` measures with. */
export declare const builtin: Table;
/** A `Measure` from tables by family; unknown families fall back to the default face's widths. */
export declare const fromTables: (tables: ReadonlyMap<string, Table>) => Measure;
/**
 * The bundled default face's widths as a `Measure`: what `metricsBuiltin` prepares, and what a draw measures with when
 * the host's fonts fail. Plain.
 */
export declare const measureBuiltin: Measure;
/** Wraps a label at `maxWidth` with any width function; shared by every layer. */
export declare const wrap: {
    (width: (text: string) => number): (run: Run) => ReadonlyArray<string>;
    (run: Run, width: (text: string) => number): ReadonlyArray<string>;
};
/**
 * Whether an address is a whole font file inlined as base64 data (`data:font/woff2;base64,…`; WOFF2, WOFF, TrueType,
 * OpenType or SFNT): what `fontsBuiltin.inline` keeps as it is, and what an SVG may embed in its `@font-face`. Plain.
 * @stability unstable
 */
export declare const isFontDataUrl: (src: string) => boolean;
/** Measures with tables: plain loops, identical everywhere. */
export declare const layerTables: Layer.Layer<TextMetrics, never, Fonts>;
/** Measures in a browser with a canvas, for fonts the page loaded without a file. */
export declare const layerCanvas: Layer.Layer<TextMetrics>;
/**
 * The bundled default face as the `Fonts` service itself: every family measures with its tables; inlining keeps a
 * data URL, gives the Geist family Geist's file, and drops any other file, which no page could fetch from the SVG.
 * What `FontFiles` answers for a family its files do not name.
 */
export declare const fontsBuiltin: typeof Fonts.Service;
/** The bundled default face, no files, no network: `fontsBuiltin` as a layer. */
export declare const layerFontsBuiltin: Layer.Layer<Fonts>;
/**
 * The bundled default face's tables as the `TextMetrics` service itself: a page that only draws provides it with
 * `Effect.provideService(Text.TextMetrics, Text.metricsBuiltin)` and carries no Layer machinery for it.
 */
export declare const metricsBuiltin: typeof TextMetrics.Service;
/**
 * Measures with the bundled default face's tables and needs no `Fonts`, so no font file: what a page that only lays
 * out provides (a board in a browser), and what server and browser share so their first scenes agree.
 */
export declare const layerBuiltin: Layer.Layer<TextMetrics>;
