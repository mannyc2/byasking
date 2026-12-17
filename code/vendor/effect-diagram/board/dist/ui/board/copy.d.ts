/**
 * Copy as an image, what `plugins.copy` runs: the board's picture on the clipboard as a PNG the page makes, in the
 * scheme the board is drawn in, and the words the live region says of it.
 */
import type * as Png from "@effect-diagram/render/Png";
import type * as Look from "@effect-diagram/scene/Look";
import type * as Text from "@effect-diagram/text/Text";
import * as Effect from "effect/Effect";
/**
 * Feature 65: the picture on the clipboard as a PNG, in words. The clipboard's write starts first, inside the key's
 * listener and its user activation, with the image as a promise the PNG settles; then the page's `png` makes the PNG.
 */
export declare const copied: (png: () => Effect.Effect<Uint8Array, Png.PngError | Text.FontError>) => Effect.Effect<string>;
/** Whether the board is drawn dark: its scheme, as the page says it at the moment of the copy. */
export declare const isDark: (scheme: Look.Scheme | undefined) => boolean;
