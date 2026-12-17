/**
 * The clock frames are drawn on: a stream of frame times (ms on the `Clock`) as each comes due. By default frames come
 * at 60 a second, paced on Effect's `Clock`, so a `TestClock` drives them in a test and real time on a page;
 * `layerFixed` sets another rate (exact, as `[30000, 1001]`). A frame's time is worked out from the rate's integers,
 * never by adding up frame lengths; a frame already past when the stream is read again is skipped, not drawn late.
 *
 * A clock on the browser's animation frames (`requestAnimationFrame`) is platform code, which motion holds none of:
 * `Layers.browser` provides one (kept with the board's views), as a layer providing this same reference.
 *
 * @since 1.0.0
 * @stability unstable
 */
import type * as Units from "@effect-diagram/scene/Units";
import * as Context from "effect/Context";
import * as Layer from "effect/Layer";
import * as Stream from "effect/Stream";
/** A source of frame times: each frame's time in ms on the `Clock`, as it comes due. */
export interface FrameClockService {
    readonly ticks: Stream.Stream<number>;
}
/**
 * Frames at `fps` from when the stream is read: frame `i` due at the start plus `frameTime(i, fps)` (to the whole ms,
 * a clock's grain), slept for on the `Clock`; a frame already past is skipped.
 */
export declare const paced: (fps: Units.Fps) => FrameClockService;
declare const FrameClock_base: Context.Reference<FrameClockService>;
/** The frame clock everything inside draws on: 60 frames a second on the `Clock` unless a layer says otherwise. */
export declare class FrameClock extends /*#__PURE__*/ FrameClock_base {
}
/** Frames at a fixed rate on the `Clock` for everything inside. */
export declare const layerFixed: (fps: Units.Fps) => Layer.Layer<never>;
export {};
