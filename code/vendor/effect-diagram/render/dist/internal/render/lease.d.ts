/**
 * The buffers of a video's raw frames, reused: a drawn frame's buffer is leased to every frame that shows it (a repeat
 * shows the one before's), given back once the last lets go, and handed to the session to draw a later frame into,
 * up to a few at a time. Plain.
 */
import * as Effect from "effect/Effect";
import type { Raster } from "./rasterizer.js";
/**
 * A drawn frame's buffer while frames still show it: each emitted frame holds it once, and so does the stream while
 * it is the last drawn (a repeat to come shows it again); the last to let go gives it back.
 */
export interface Lease {
    readonly data: Uint8Array;
    holds: number;
}
/** A frame as shown: its buffer and size, and `release`, which lets its buffer go (once). */
export interface Shown {
    readonly data: Uint8Array;
    readonly width: number;
    readonly height: number;
    readonly release: Effect.Effect<void>;
}
/**
 * Buffers given back by released frames, for the frames still to draw: at most `most`. A buffer a session did not
 * fill is kept for the next frame (`give`); one it took over and filled comes back with the frame. `show` leases each
 * frame its buffer: a drawn one (a raster) its own, a repeat (none) the one before's; `none` is the lease before the
 * first frame.
 */
export declare const leases: (most: number) => {
    take: () => Uint8Array | undefined;
    give: (data: Uint8Array) => void;
    show: (before: Lease, raster: Raster | undefined) => readonly [Lease, Shown];
    none: Lease;
};
