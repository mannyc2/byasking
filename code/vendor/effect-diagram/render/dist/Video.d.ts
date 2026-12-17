/**
 * Video from frames through an `Encoder` service: the contract a host fills, with no platform in it. `encode` hands
 * the encoder a stream of `Frames.Frame` (raw RGBA unless the frames were drawn as PNG) and what to write (`format`,
 * `fps`, size, `out`), and the encoder answers how many frames it wrote, how many bytes, and how long the video runs.
 * The encoder gives each frame's buffer back (`Frame.release`) once it has written the frame's bytes, so the frames
 * can be drawn into it again.
 *
 * One encoder ships here: ffmpeg, found on PATH (or at a path) and never a dependency, spawned through the
 * platform's `process/ChildProcess` (`layerFfmpeg`, `layerFfmpegAt`, and `layerFfmpegFirst`, which falls back from
 * one ffmpeg to the next); the command's host provides it. A page may provide one through WebCodecs, and a program
 * may provide its own in a few lines (`Layer.succeed(Video.Encoder, Video.Encoder.of({ encode }))`). A program that
 * encodes without one fails to build: `Encoder` is in what `encode` requires.
 *
 *   Frames.stream(timeline, { fps: 30 }).pipe(Video.encode({ format: "mp4", fps: 30, width, height, out }))
 *
 * @stability unstable
 * @since 1.0.0
 */
import * as Units from "@effect-diagram/scene/Units";
import * as Array from "effect/Array";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner";
import * as Schema from "effect/Schema";
import * as Stream from "effect/Stream";
import type * as Frames from "./Frames.js";
declare const VideoError_base: Schema.Class<VideoError, Schema.TaggedStruct<"VideoError", {
    readonly reason: Schema.String;
    readonly cause: Schema.optional<Schema.Defect>;
}>, import("effect/Cause").YieldableError & {
    readonly "~effect-diagram/render/VideoError": unique symbol;
}>;
/** Why a video was not written: the encoder's reason, and what it failed on. */
export declare class VideoError extends /*#__PURE__*/ VideoError_base {
}
/** The containers an encoder may write: MP4 (no alpha), WebM and MOV (alpha kept), GIF. */
export type Format = "mp4" | "webm" | "mov" | "gif";
/** What to write: the container, the rate the frames were drawn at, their size in device pixels, and where. */
export interface EncodeOptions {
    readonly format: Format;
    /** Frames a second, as the frames were drawn: a whole number, or a ratio (`[30000, 1001]`). */
    readonly fps: Units.Fps;
    readonly width: number;
    readonly height: number;
    /** Where the video goes: a path, or whatever names a destination to the encoder. */
    readonly out: string;
    /** From 0 (smallest) to 1 (best), where the encoder can say; its own default otherwise. */
    readonly quality?: number | undefined;
}
/** What an encoder wrote: where, how many frames, how many bytes, and how long the video runs in ms. */
export interface EncodeReport {
    readonly out: string;
    readonly frames: number;
    readonly bytes: number;
    readonly durationMs: number;
}
declare const Encoder_base: Context.ServiceClass<Encoder, "effect-diagram/Video/Encoder", {
    readonly encode: <E, R>(frames: Stream.Stream<Frames.Frame, E, R>, options: EncodeOptions) => Effect.Effect<EncodeReport, VideoError | E, R>;
}>;
/**
 * Writes a video from frames. `encode` runs the stream once, in order, writes each frame's bytes, gives each frame
 * back once written (`Frame.release`), and fails with `VideoError` when the video cannot be written; a frame's own
 * failure is the failure.
 * @stability unstable
 */
export declare class Encoder extends /*#__PURE__*/ Encoder_base {
}
/**
 * A layer that provides the `Encoder`, failing with `E` and needing `R` as it builds: a host's (`layerFfmpeg`, a page's
 * WebCodecs) or a program's own, swapped in where the program is run (`Effect.provide(videoLayer)`).
 * @stability unstable
 */
export type EncoderLayer<E = never, R = never> = Layer.Layer<Encoder, E, R>;
/** The length of `frames` frames at a rate, in ms. */
export declare const durationOf: (frames: number, fps: Units.Fps) => number;
/**
 * The frames as a video, through the program's `Encoder`: data-last for a pipe
 * (`Frames.stream(t).pipe(Video.encode(options))`), or data-first.
 * @stability unstable
 */
export declare const encode: {
    (options: EncodeOptions): <E, R>(frames: Stream.Stream<Frames.Frame, E, R>) => Effect.Effect<EncodeReport, VideoError | E, R | Encoder>;
    <E, R>(frames: Stream.Stream<Frames.Frame, E, R>, options: EncodeOptions): Effect.Effect<EncodeReport, VideoError | E, R | Encoder>;
};
/** What an ffmpeg encoder needs from the platform: a process spawner, and files to stat what it wrote. */
type Platform = ChildProcessSpawner.ChildProcessSpawner | FileSystem.FileSystem;
/**
 * The ffmpeg at `executable` (a path, or a name PATH finds; `ffmpeg` by default) as an `Encoder`: the frames piped
 * in as raw RGBA at their rate and size, the video written to `out`. Frames drawn as PNG are refused: ffmpeg is
 * handed raw pixels. `layerFfmpegAt` provides it.
 * @stability unstable
 */
export declare const makeFfmpeg: (executable?: string) => Effect.Effect<Encoder["Service"], never, Platform>;
/**
 * The ffmpeg at `executable` (a path, or a name PATH finds) as the program's `Encoder` (`makeFfmpeg`).
 * @stability unstable
 */
export declare const layerFfmpegAt: (executable: string) => Layer.Layer<Encoder, never, Platform>;
/**
 * ffmpeg on PATH as the program's `Encoder` (`layerFfmpegAt("ffmpeg")`).
 * @stability unstable
 */
export declare const layerFfmpeg: Layer.Layer<Encoder, never, Platform>;
/**
 * The ffmpeg programs at `executables`, tried in turn as one `Encoder` (an `ExecutionPlan` of their layers): a
 * video the first cannot write (not there, or failing) is written by the next, from the first frame again, so the
 * frames must be a stream that runs again (`Frames.stream` is): the command host's `ED_FFMPEG`, then PATH's.
 * @stability unstable
 */
export declare const layerFfmpegFirst: (executables: Array.NonEmptyReadonlyArray<string>) => Layer.Layer<Encoder, never, Platform>;
export {};
