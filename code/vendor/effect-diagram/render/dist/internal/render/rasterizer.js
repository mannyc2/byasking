/**
 * What a rasterizer is (`Png.Rasterizer`), what it is asked and what it returns, and why it fails (`Png.PngError`):
 * the contract every engine meets and `Png` and `Frames` draw through. `Png.ts` re-exports it.
 */
import * as Context from "effect/Context";
import * as Schema from "effect/Schema";
/**
 * Why a PNG or a rasterizer failed: `reason` says it in words, and `cause` keeps what was thrown or failed beneath,
 * when there was something (a custom rasterizer's engine rejecting, say).
 */
export class PngError extends /*#__PURE__*/ Schema.TaggedError()("PngError", {
    reason: Schema.String,
    cause: /*#__PURE__*/ Schema.optionalKey(/*#__PURE__*/ Schema.Defect())
}) {
}
/**
 * SVG text to PNG bytes, `scale` device pixels per CSS pixel. The SVG is drawn as it is written: an SVG that reads
 * custom properties (`Svg.write`'s `"variables"`) is drawn without them, so a caller writes it with
 * `colorMode: "literal"`. `images` holds the bytes of each picture the SVG names by an http(s) address it cannot load
 * itself, keyed by that address: resvg asks for those alone, so a picture named by a relative path or a bare name is
 * not drawn. An address on a domain that never resolves (`.invalid`, RFC 2606) is one nothing fetches. `session`,
 * where a rasterizer has one, opens a session for many frames; without it, `Frames` rasterizes each frame as a PNG.
 */
export class Rasterizer extends /*#__PURE__*/ Context.Service()("effect-diagram/Png/Rasterizer") {
}
export const badScale = (scale) => Number.isFinite(scale) && scale > 0
    ? undefined
    : new PngError({ reason: `scale must be a positive finite number, got ${scale}` });
/** What was thrown or failed beneath, kept as the error's `cause`, its message as the reason. */
export const failed = (cause) => new PngError({ reason: cause instanceof Error ? cause.message : globalThis.String(cause), cause });
/** resvg is an optional peer dependency: a host without it is told which package to install. */
export const missing = (pkg) => (cause) => new PngError({
    reason: `PNGs need ${pkg}, an optional peer dependency that did not load (${failed(cause).reason}): install it beside effect-diagram, as \`bun add ${pkg}\``,
    cause
});
