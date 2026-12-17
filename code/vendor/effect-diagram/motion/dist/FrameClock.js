import * as Clock from "effect/Clock";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Stream from "effect/Stream";
import { frameTime } from "./internal/motion/signal.js";
/**
 * Frames at `fps` from when the stream is read: frame `i` due at the start plus `frameTime(i, fps)` (to the whole ms,
 * a clock's grain), slept for on the `Clock`; a frame already past is skipped.
 */
export const paced = (fps) => ({
    ticks: Stream.unwrap(Effect.map(Clock.currentTimeMillis, (start) => Stream.unfold(0, (i) => Effect.gen(function* () {
        const now = yield* Clock.currentTimeMillis;
        let k = i;
        while (start + Math.round(frameTime(k, fps)) < now)
            k++;
        const due = start + Math.round(frameTime(k, fps));
        if (due > now)
            yield* Effect.sleep(due - now);
        return [due, k + 1];
    }))))
});
/** The frame clock everything inside draws on: 60 frames a second on the `Clock` unless a layer says otherwise. */
export class FrameClock extends /*#__PURE__*/ Context.Reference("~effect-diagram/motion/FrameClock", {
    defaultValue: () => paced(60)
}) {
}
/** Frames at a fixed rate on the `Clock` for everything inside. */
export const layerFixed = (fps) => Layer.succeed(FrameClock)(paced(fps));
