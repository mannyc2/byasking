/**
 * PNG from a scene through a `Rasterizer` service: a WASM rasterizer in the CLI and the MCP server (so an agent can
 * look at what it drew), the browser's canvas in pages. `write` writes the SVG with literal colours and no faces
 * (`Svg.write` with `colorMode: "literal"` and `font: "none"`, on the look's canvas colour, another colour, or nothing,
 * for an alpha channel), and hands the rasterizer the faces the text names (read through `Text.Fonts`) and the
 * pictures the scene names (read through `Assets` when the program has one; raster data URLs need none) as bytes
 * beside it, each picture named in the SVG by a reserved address (`https://effect-diagram.invalid/<n>`): nothing
 * rewrites the SVG it wrote, and no picture is written into it as text. A picture nothing resolves is a dashed
 * placeholder. Lines that keep their width (`strokeScaling: "fixed"`), which the SVG marks `non-scaling-stroke` for
 * browsers, are drawn so that resvg, which reads no `vector-effect`, keeps them too.
 *
 * A rasterizer may also open a `session` for the many frames of a video (`Frames`): its fonts given once as files,
 * its pictures handed over once, each frame's SVG written with literal colours, and each frame returned as raw RGBA
 * (straight alpha, for ffmpeg's `-pix_fmt rgba`) or PNG. The session is open while its scope is. A frame may be drawn
 * into a buffer the caller hands back (`target`): the pool's workers fill it and hand it over without a copy, so the
 * frames of a video reuse a few buffers instead of allocating each frame's pixels.
 *
 * - `layerWasm` is resvg compiled to WASM (`@resvg/resvg-wasm`, an optional peer dependency: without it a PNG fails
 *   with a `PngError` that names the package to install). On the first PNG, once per layer, it reads the WASM file
 *   and the default face as TrueType (resvg reads no WOFF2) through `FileSystem` and `Path`, which the bins' platform
 *   layer provides; a host without them fails only its PNGs. It hands resvg each picture's bytes and keeps a PNG's
 *   longer side within 8,000 px, the most a vision model takes. Its sessions draw one frame at a time.
 * - `layerWasmPool` is `layerWasm` with sessions that draw on worker threads (Web Workers: Bun, Deno and browsers;
 *   or threads the host starts, `spawn`), each holding resvg set up once, as many frames at once as there are workers.
 * - `layerNative` is resvg as a native module (`@resvg/resvg-js`, an optional peer dependency), several times faster
 *   at filters (shadows, blurs, grain) than WASM; one frame at a time.
 * - `layerAuto` is the first of those that builds: native where `@resvg/resvg-js` loads, else the pool where
 *   `@resvg/resvg-wasm` loads and there are workers, else `layerWasm`.
 *
 * Each layer loads its resvg once, on its first PNG, and keeps it while the layer is open (`RcRef`); a load that
 * fails is tried again on the next PNG.
 *
 * @stability unstable
 * @since 1.0.0
 */
import type * as Look from "@effect-diagram/scene/Look";
import * as Scene from "@effect-diagram/scene/Scene";
import type * as Text from "@effect-diagram/text/Text";
import * as Effect from "effect/Effect";
import type * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import type * as Path from "effect/Path";
import { PngError, Rasterizer } from "./internal/render/rasterizer.js";
export { PngError, Rasterizer } from "./internal/render/rasterizer.js";
export type { Format, Raster, RasterizeOptions, Session, SessionOptions } from "./internal/render/rasterizer.js";
/** How `write` draws a scene. */
export interface WriteOptions {
    /** Device pixels per CSS pixel (2). */
    readonly scale?: number | undefined;
    /** Whose colours: the light scheme's unless `"dark"`. */
    readonly scheme?: "light" | "dark" | undefined;
    /** The look whose canvas is the background, when the background is the canvas. */
    readonly look?: Look.Look | undefined;
    /**
     * What shows behind the marks: the look's canvas (`"canvas"`, the default: the scene's own without a look, white
     * without either), nothing (`"transparent"`), or a token or a CSS colour.
     */
    readonly background?: "canvas" | "transparent" | (string & {}) | undefined;
}
/**
 * The SVG `write` hands the rasterizer for a scene, and the pictures it names, by their reserved addresses: literal
 * colours, no faces, its background its own, lines that keep their width drawn for resvg.
 */
export declare const literalSvg: (scene: Scene.Scene, options: WriteOptions | undefined, named: (href: string) => string | undefined) => string;
/**
 * The faces `write` hands the rasterizer for a scene: each face its text names, inlined once through `Text.Fonts`,
 * those resvg reads (TrueType, OpenType) as bytes.
 */
export declare const faces: (scene: Scene.Scene) => Effect.Effect<ReadonlyArray<Uint8Array>, Text.FontError, Text.Fonts>;
/**
 * The scene as a PNG at `scale` (2), on its `background` (`WriteOptions`): written with literal colours and no faces,
 * its faces read through `Text.Fonts` and handed to the rasterizer as bytes, its pictures read through `Assets` when
 * the program has one and handed over the same way, and its lines that keep their width drawn so that resvg keeps
 * them. A rasterizer is optional (PAT-03): a program without one fails with a `PngError` that names the layers to
 * provide.
 */
export declare const write: {
    (options?: WriteOptions): (scene: Scene.Scene) => Effect.Effect<Uint8Array, PngError | Text.FontError, Text.Fonts>;
    (scene: Scene.Scene, options?: WriteOptions): Effect.Effect<Uint8Array, PngError | Text.FontError, Text.Fonts>;
};
/**
 * A worker thread a host starts for `layerWasmPool` where there are no Web Workers (Node's `worker_threads`): messages
 * posted to it with what they hand over rather than copy, its answers and failures, and its end.
 */
export interface Thread {
    readonly post: (message: unknown, transfer: ReadonlyArray<unknown>) => void;
    /** Where the thread's answers go from now on, replacing where they went before. */
    readonly listen: (onMessage: (data: unknown) => void, onError: (reason: string) => void) => void;
    readonly terminate: () => void;
}
/**
 * resvg in WASM, with the default face: the module, its WASM and the face's three weights are read on the first PNG,
 * once per layer (a failed load is tried again on the next PNG), so a command that draws none never loads them, and
 * a host without them fails only its PNGs. Its sessions draw one frame at a time, on the calling fiber.
 * @stability unstable
 */
export declare const layerWasm: Layer.Layer<Rasterizer, PngError, FileSystem.FileSystem | Path.Path>;
/**
 * `layerWasm`, with sessions that draw on `size` worker threads (one fewer than the machine's cores unless given),
 * each holding resvg in WASM set up once with the session's fonts and pictures; the workers end with the session.
 * They are Web Workers unless the host gives `spawn`, which starts a thread that imports `module` (a URL) and calls its
 * `run` with the thread's port (Node's `worker_threads`: `parentPort`). Sessions fail where there are neither; PNGs
 * are drawn on the calling fiber, as `layerWasm` draws them.
 * @stability unstable
 */
export declare const layerWasmPool: (options?: {
    readonly size?: number | undefined;
    readonly spawn?: ((module: string) => Thread) | undefined;
}) => Layer.Layer<Rasterizer, PngError, FileSystem.FileSystem | Path.Path>;
/**
 * resvg as a native module (`@resvg/resvg-js`), with the default face and no system fonts (so a PNG is the same on
 * every machine). It reads faces from files only: faces given as bytes are written to a temporary folder, kept for
 * the next PNG or session that names the same faces (the last 16 sets) and removed with the layer. Its sessions draw
 * one frame at a time, on the calling fiber.
 * @stability unstable
 */
export declare const layerNative: Layer.Layer<Rasterizer, PngError, FileSystem.FileSystem | Path.Path>;
/**
 * The fastest rasterizer this host has, chosen as the layer builds: `layerNative` where `@resvg/resvg-js` loads,
 * else `layerWasmPool()` where `@resvg/resvg-wasm` loads and there are Web Workers, else `layerWasm` (whose PNGs then
 * fail with the package to install).
 * @stability unstable
 */
export declare const layerAuto: Layer.Layer<Rasterizer, PngError, FileSystem.FileSystem | Path.Path>;
