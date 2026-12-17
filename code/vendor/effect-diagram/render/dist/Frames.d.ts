/**
 * The frames of a video: a seekable timeline (a `Motion` timeline or a `Transition` as it is, or anything with a
 * `durationMs` and a `sample`) drawn
 * at a fixed rate through a `Png.Rasterizer` session, each frame raw RGBA (for `ffmpeg -f rawvideo -pix_fmt rgba`)
 * or PNG, in order. Frame `i` is tick `i` at the rate (`Units.Fps`: a whole number, or a ratio such as `[30000, 1001]`),
 * at `i × 1000 × den / num` ms, worked out from the tick each time, so no error builds up; the last is the end
 * itself, as `Motion.frames` plays them. A seekable that counts frames itself (`atFrame`) is asked by tick.
 *
 * Before the first frame, what every frame needs is known once (`Scene.Manifest`), for what the session takes once:
 * - Pictures: each address read once through `Assets`, and scaled down once to the most pixels any frame draws it at,
 *   its camera's zoom included (with a quarter to spare), in halves so that a photograph keeps its detail; the session
 *   holds their bytes, and no frame carries a picture as text.
 * - Faces: each face the text names, inlined once through `Text.Fonts`; those resvg reads (TrueType, OpenType) are
 *   given to the session, and the default face is always there.
 * - Grain: the noise of each grain drawn once, as a seamless tile that the frames repeat. A grain's seed is its
 *   effect's own (`Scene.Defs`), fixed in the drawing's space, never drawn afresh per frame, so a still shot does not
 *   flicker and a frame like the one before stays one to reuse.
 *
 * A seekable that gives its `manifest` is read once per frame, as each frame is drawn, and never before: each tick is
 * asked for at most once. One without is read once through before the first frame, its scenes kept for the drawing
 * (up to 1,024 of them; a longer video reads the rest again).
 *
 * Then each frame's scene is written with literal colours (`Svg.write` with `colorMode: "literal"` and no faces), its
 * lines that keep their width (`strokeScaling: "fixed"`) drawn so that resvg keeps them, on its `background` (the
 * timeline's viewport's backdrop, else the canvas; `"transparent"` gives an alpha channel), and drawn. A frame whose
 * scene, or whose SVG, is the one before's is not drawn again: it carries that frame's bytes, marked `repeat`. The
 * pictures a frame names are read off its marks. With no session, frames are drawn one by one as PNG.
 *
 * Each frame's `release` gives its buffer back once its bytes are written out (an encoder's pipe, a file): raw frames
 * are then drawn into the buffers released frames gave back, up to two per frame the session draws at once, which a
 * session on workers hands over and back without a copy (`Png.layerWasmPool`). A frame not released keeps its
 * buffer, and the next is drawn into a new one. Nothing may read a frame's `data` after its `release`.
 *
 * Layers are drawn once (`reuse`): a top-level group that holds effects or pictures, whose blends fall inside its own
 * effects, is drawn into a picture at the map one frame draws it at, and pasted by each frame that draws it again: in
 * place where it has only moved by whole pixels (the camera moves by whole pixels, so a pan keeps it exact), scaled
 * and turned while it moves, and drawn exactly wherever it rests. A layer off the canvas is not drawn at all.
 *
 * The stream records `frames.render.duration` (ms a drawn frame took), `frames.repeat.count` (frames that repeat the
 * one before) and `frames.buffer.allocated.bytes` (bytes of frames drawn into a new buffer, not one given back) as
 * `effect/Metric`s (`metrics`).
 *
 * @stability unstable
 * @since 1.0.0
 */
import * as Scene from "@effect-diagram/scene/Scene";
import * as Units from "@effect-diagram/scene/Units";
import type * as Viewport from "@effect-diagram/scene/Viewport";
import type * as Text from "@effect-diagram/text/Text";
import * as Effect from "effect/Effect";
import * as Metric from "effect/Metric";
import * as Stream from "effect/Stream";
import * as Png from "./Png.js";
/**
 * What can be filmed: a length in ms (`durationMs`), perhaps a fixed viewport, and the scene at any ms in it
 * (`sample`); perhaps the scene at a tick of a rate (`atFrame`, asked instead of `sample`), and what every frame needs
 * (`manifest`, so no frame is read before it is drawn). A `Motion` timeline and a `Transition` are seekables as they
 * are.
 */
export interface Seekable {
    readonly durationMs: number;
    readonly viewport?: Viewport.Viewport | undefined;
    readonly sample: (ms: number) => Scene.Scene;
    /** The scene at a frame of a rate: `frame` is a whole tick, 0 the first. */
    readonly atFrame?: ((frame: number, fps: Units.Fps) => Scene.Scene) | undefined;
    readonly manifest?: (() => Scene.Manifest) | undefined;
}
/**
 * Whether a value is something to film: a length in ms (`durationMs`) and the scene at an ms (`sample`). Total: any
 * value may be asked; options never hold a seek.
 */
export declare const isSeekable: (u: unknown) => u is Seekable;
export interface Options {
    /** Frames a second (30): a whole number, or a ratio (`[30000, 1001]`). */
    readonly fps?: Units.Fps | undefined;
    /** Device pixels per CSS pixel (1): a 1080 by 1920 frame at 1 is 1080 by 1920 pixels. */
    readonly scale?: number | undefined;
    /** Raw pixels (`"rgba"`, the default: 4 bytes a pixel, row by row, straight alpha) or PNG. */
    readonly format?: Png.Format | undefined;
    /** Whose colours the frames take: the light scheme's unless `"dark"`. */
    readonly scheme?: "light" | "dark" | undefined;
    /** What shows behind the marks: the timeline's viewport's backdrop unless given, else the canvas. */
    readonly background?: "canvas" | "transparent" | (string & {}) | undefined;
    /**
     * How frames reuse what they drew. A layer is a top-level group that holds effects or pictures (a polaroid and its
     * shadow): drawn once into a picture, which the frames that draw it again paste instead.
     * - `"moving"` (the default): pasted as it moves, scaled and turned; drawn exactly in each frame where it rests.
     * - `"exact"`: pasted only where it draws the same pixels, moved by whole pixels; drawn afresh otherwise.
     * - `"none"`: every frame drawn whole, the camera where the timeline puts it.
     *
     * Unless `"none"`, the camera is moved by whole device pixels, so a layer it pans over stays exact.
     */
    readonly reuse?: "moving" | "exact" | "none" | undefined;
}
/**
 * One frame: its place and time, its size in device pixels, and its bytes; `repeat` when the frame before drew it.
 * `release` gives its buffer back for a later frame once its bytes are written out; nothing may read `data` after.
 */
export interface Frame {
    readonly index: number;
    readonly timeMs: number;
    readonly width: number;
    readonly height: number;
    readonly data: Uint8Array;
    readonly repeat: boolean;
    readonly release: Effect.Effect<void>;
}
/** What the stream records as it draws. */
export declare const metrics: {
    /** How long each drawn frame took, in ms. */
    readonly renderDuration: Metric.Histogram<number>;
    /** Frames that repeat the one before, drawn not again. */
    readonly repeats: Metric.Counter<number>;
    /** Bytes of frames drawn into a new buffer rather than one a released frame gave back. */
    readonly allocatedBytes: Metric.Counter<number>;
};
/**
 * The time of every frame: tick `i` (at `Units.frameTime`, worked out from the tick so no error builds up) up to the
 * end, and the end itself last, as `Motion.frames` plays them: `Units.frameCount` frames.
 */
export declare const times: {
    (fps?: Units.Fps): (timeline: Seekable) => ReadonlyArray<number>;
    (timeline: Seekable, fps?: Units.Fps): ReadonlyArray<number>;
};
/**
 * The frames of `timeline`, in order, each drawn by the program's rasterizer through one session (several at once
 * when the session draws several), its pictures, faces and grain set up once before the first, and its layers drawn
 * once and pasted (`reuse`). The session closes, and its workers end, when the stream does, however early.
 */
export declare const stream: {
    (options?: Options): (timeline: Seekable) => Stream.Stream<Frame, Png.PngError | Text.FontError, Png.Rasterizer | Text.Fonts>;
    (timeline: Seekable, options?: Options): Stream.Stream<Frame, Png.PngError | Text.FontError, Png.Rasterizer | Text.Fonts>;
};
