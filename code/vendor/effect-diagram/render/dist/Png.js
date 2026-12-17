import * as Scene from "@effect-diagram/scene/Scene";
import * as Array from "effect/Array";
import * as Effect from "effect/Effect";
import { dual } from "effect/Function";
import * as Layer from "effect/Layer";
import * as Assets from "./Assets.js";
import { facesOf, fontsInto } from "./internal/render/faces.js";
import { forResvg } from "./internal/render/forResvg.js";
import { NATIVE, nativeService, sizeOf, WASM, wasmService, where } from "./internal/render/pngEngine.js";
import { badScale, PngError, Rasterizer } from "./internal/render/rasterizer.js";
import { reserved } from "./internal/render/resvg.js";
import { safeCssValue } from "./internal/svg/escape.js";
import * as Svg from "./Svg.js";
export { PngError, Rasterizer } from "./internal/render/rasterizer.js";
/** The colour behind the marks: the look's canvas, else the scene's, else white; any other background as it is. */
const backgroundOf = (scene, options, scheme) => {
    const background = options?.background ?? "canvas";
    if (background !== "canvas")
        return background;
    const look = options?.look;
    const own = scene.palette["canvas"];
    const canvas = look === undefined
        ? (scheme === "dark" ? own?.dark : undefined) ?? own?.light
        : (scheme === "dark" ? look.dark ?? look.light : look.light).canvas;
    return canvas !== undefined && safeCssValue(canvas) ? canvas : "#fff";
};
/**
 * The SVG `write` hands the rasterizer for a scene, and the pictures it names, by their reserved addresses: literal
 * colours, no faces, its background its own, lines that keep their width drawn for resvg.
 */
export const literalSvg = (scene, options, named) => {
    const scheme = options?.scheme === "dark" ? "dark" : "light";
    return Svg.write(forResvg(scene), {
        scheme,
        colorMode: "literal",
        font: "none",
        background: backgroundOf(scene, options, scheme),
        images: named
    });
};
/**
 * The faces `write` hands the rasterizer for a scene: each face its text names, inlined once through `Text.Fonts`,
 * those resvg reads (TrueType, OpenType) as bytes.
 */
export const faces = (scene) => {
    const used = new Map();
    fontsInto(used, scene);
    return facesOf(used.values());
};
/**
 * The scene as a PNG at `scale` (2), on its `background` (`WriteOptions`): written with literal colours and no faces,
 * its faces read through `Text.Fonts` and handed to the rasterizer as bytes, its pictures read through `Assets` when
 * the program has one and handed over the same way, and its lines that keep their width drawn so that resvg keeps
 * them. A rasterizer is optional (PAT-03): a program without one fails with a `PngError` that names the layers to
 * provide.
 */
export const write = /*#__PURE__*/ dual((args) => Scene.isScene(args[0]), 
/*#__PURE__*/ Effect.fn("effect-diagram/Png/write")(function* (scene, options) {
    const scale = options?.scale ?? 2;
    const invalid = badScale(scale);
    if (invalid !== undefined)
        return yield* invalid;
    const rasterizer = yield* Effect.serviceOption(Rasterizer).pipe(Effect.flatMap(Effect.fromOption), Effect.mapError(() => new PngError({ reason: "no rasterizer: provide Png.layerWasm, Png.layerNative or Png.layerAuto for PNGs" })));
    const pictures = yield* Assets.pictures(scene);
    const { images, named } = reserved(Array.map([...pictures], ([href, r]) => [href, r.bytes]));
    const fonts = yield* faces(scene);
    const svg = literalSvg(scene, options, (href) => named.get(href));
    return yield* rasterizer.rasterize(svg, { scale, fonts, ...(images.size > 0 && { images }) });
}));
/**
 * resvg in WASM, with the default face: the module, its WASM and the face's three weights are read on the first PNG,
 * once per layer (a failed load is tried again on the next PNG), so a command that draws none never loads them, and
 * a host without them fails only its PNGs. Its sessions draw one frame at a time, on the calling fiber.
 * @stability unstable
 */
export const layerWasm = /*#__PURE__*/ Layer
    .effect(Rasterizer, /*#__PURE__*/ wasmService(undefined));
/**
 * `layerWasm`, with sessions that draw on `size` worker threads (one fewer than the machine's cores unless given),
 * each holding resvg in WASM set up once with the session's fonts and pictures; the workers end with the session.
 * They are Web Workers unless the host gives `spawn`, which starts a thread that imports `module` (a URL) and calls its
 * `run` with the thread's port (Node's `worker_threads`: `parentPort`). Sessions fail where there are neither; PNGs
 * are drawn on the calling fiber, as `layerWasm` draws them.
 * @stability unstable
 */
export const layerWasmPool = (options) => Layer.effect(Rasterizer, wasmService({ size: sizeOf(options?.size), spawn: options?.spawn }));
/**
 * resvg as a native module (`@resvg/resvg-js`), with the default face and no system fonts (so a PNG is the same on
 * every machine). It reads faces from files only: faces given as bytes are written to a temporary folder, kept for
 * the next PNG or session that names the same faces (the last 16 sets) and removed with the layer. Its sessions draw
 * one frame at a time, on the calling fiber.
 * @stability unstable
 */
export const layerNative = /*#__PURE__*/ Layer
    .effect(Rasterizer, nativeService);
/**
 * The fastest rasterizer this host has, chosen as the layer builds: `layerNative` where `@resvg/resvg-js` loads,
 * else `layerWasmPool()` where `@resvg/resvg-wasm` loads and there are Web Workers, else `layerWasm` (whose PNGs then
 * fail with the package to install).
 * @stability unstable
 */
export const layerAuto = /*#__PURE__*/ where(NATIVE, nativeService).pipe(
/*#__PURE__*/ Layer.catchCause(() => where(WASM, Effect.suspend(() => typeof Worker === "undefined"
    ? Effect.fail(new PngError({ reason: "no Web Workers here" }))
    : wasmService({ size: sizeOf(undefined), spawn: undefined })))), 
/*#__PURE__*/ Layer.catchCause(() => layerWasm));
