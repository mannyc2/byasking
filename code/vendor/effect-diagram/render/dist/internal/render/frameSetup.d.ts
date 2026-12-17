/**
 * What `Frames` sets up once before a video's first frame: each picture read once and scaled down once to the most
 * pixels any frame draws it at, each grain's tile drawn once, and the drawing a sprite or a picture goes through (the
 * session's, or one PNG at a time where the rasterizer opens no sessions).
 */
import type * as Scene from "@effect-diagram/scene/Scene";
import * as Effect from "effect/Effect";
import type { Format, PngError, Rasterizer, Session } from "./rasterizer.js";
/** SVG drawn at the frames' scale into bytes a later drawing reads as a picture, with the pictures it names. */
export type Draw = (svg: string, images: ReadonlyMap<string, Uint8Array>) => Effect.Effect<Uint8Array, PngError>;
/** Through a session: PNG, stored as it is when the session gives raw pixels (the fastest PNG to read back). */
export declare const drawIn: (session: Session, format: Format) => Draw;
/**
 * Each picture's bytes under its reserved address: read once, and scaled down once where every frame draws it smaller
 * than it is, `concurrency` at a time. Pictures nothing resolves are left out (they draw as placeholders).
 */
export declare const picturesFor: (draw: Draw, scale: number, wanted: Scene.Manifest["images"], concurrency: number) => Effect.Effect<{
    readonly named: ReadonlyMap<string, string>;
    readonly images: ReadonlyMap<string, Uint8Array>;
}, PngError, never>;
/** Each grain's tile, drawn once at the frames' scale, as a data URL. */
export declare const tilesFor: (r: Rasterizer["Service"], grains: Scene.Manifest["grains"], scale: number) => Effect.Effect<Map<string, string>, PngError, never>;
/** A session over a rasterizer without one: each frame a PNG, one at a time. */
export declare const oneByOne: (r: Rasterizer["Service"], scale: number) => Session;
/**
 * The pictures a scene's marks name (`hrefs`, read off the marks, never the SVG), each once, by its reserved address:
 * what a drawing is handed beside its SVG.
 */
export declare const picturesNamed: (named: ReadonlyMap<string, string>, images: ReadonlyMap<string, Uint8Array>) => (hrefs: Iterable<string>) => Array<readonly [string, Uint8Array]>;
