/**
 * Units, told apart when compiling and free when running. A length on the screen (`ScreenPx`) and a length in the
 * scene's own space (`WorldPx`) are both numbers, as are milliseconds of time (`Ms`) and a count of frames (`Tick`),
 * and a mark's id (`MarkId`) and a group's (`GroupId`) are both strings; each here is a newtype (`effect/Newtype`) of
 * its number or string, so handing a world length where a screen length is wanted, or frames where milliseconds are,
 * does not compile. Each is wrapped and unwrapped by its iso (`ScreenPx.set(12)`, `ScreenPx.get(px)`), and a world
 * length goes to the screen only through a zoom (`toScreen`, `toWorld`).
 *
 * Newtypes are unstable in Effect 4.2, so these are reached by this path alone.
 *
 * @since 1.0.0
 */
import * as Duration from "effect/Duration";
import * as Newtype from "effect/Newtype";
import * as Option from "effect/Option";
import * as Predicate from "effect/Predicate";
import * as Result from "effect/Result";
import * as Schema from "effect/Schema";
/**
 * Wraps a number as a screen length (`set`) and unwraps one (`get`).
 * @stability unstable
 */
export const ScreenPx = /*#__PURE__*/ Newtype.makeIso();
/**
 * Wraps a number as a world length (`set`) and unwraps one (`get`).
 * @stability unstable
 */
export const WorldPx = /*#__PURE__*/ Newtype.makeIso();
/**
 * Wraps a number as milliseconds (`set`) and unwraps them (`get`).
 * @stability unstable
 */
export const Ms = /*#__PURE__*/ Newtype.makeIso();
/**
 * Wraps a number as a frame count (`set`) and unwraps one (`get`).
 * @stability unstable
 */
export const Tick = /*#__PURE__*/ Newtype.makeIso();
/**
 * Wraps a string as a mark's id (`set`) and unwraps one (`get`).
 * @stability unstable
 */
export const MarkId = /*#__PURE__*/ Newtype.makeIso();
/**
 * Wraps a string as a group's id (`set`) and unwraps one (`get`).
 * @stability unstable
 */
export const GroupId = /*#__PURE__*/ Newtype.makeIso();
/**
 * The number or string inside any of these.
 * @stability unstable
 */
export const value = Newtype.value;
/**
 * A world length on the screen at a zoom (screen pixels per world pixel).
 * @stability unstable
 */
export const toScreen = (length, zoom) => ScreenPx.set(Newtype.value(length) * zoom);
/**
 * A screen length in the world at a zoom (screen pixels per world pixel).
 * @stability unstable
 */
export const toWorld = (length, zoom) => WorldPx.set(Newtype.value(length) / zoom);
/**
 * Frames at a rate (frames a second) as milliseconds.
 * @stability unstable
 */
export const ticksToMs = (ticks, fps) => Ms.set(Newtype.value(ticks) * 1000 / fps);
/**
 * A rate as its two whole parts, when it is one: both finite and above zero. None for any other, so each caller says
 * what an unusable rate means (a motion signal fails, a film takes its default). Total: any value may be asked.
 */
export const fpsRatio = (fps) => {
    const [num, den] = Predicate.isNumber(fps) ? [fps, 1] : fps;
    return Number.isFinite(num) && Number.isFinite(den) && num > 0 && den > 0 ? Option.some([num, den]) : Option.none();
};
/**
 * The time of frame `frame` (rounded to a whole frame) at a rate whose parts are above zero, in ms:
 * `frame × 1000 × den / num`, one division, so 29.97 never drifts.
 */
export const frameTime = (frame, fps) => {
    const [num, den] = Predicate.isNumber(fps) ? [fps, 1] : fps;
    return (Math.round(frame) * 1000 * den) / num;
};
/**
 * How many frames show `[0, durationMs]` at a rate whose parts are above zero: frame 0 to the first at or past the
 * end, which shows the end. A length that is a frame's own time (`frameTime`), off by the division's rounding, ends
 * on that frame, not the next; a length that is not finite or not above zero is one frame.
 */
export const frameCount = (durationMs, fps) => {
    const [num, den] = Predicate.isNumber(fps) ? [fps, 1] : fps;
    const d = Number.isFinite(durationMs) && durationMs > 0 ? durationMs : 0;
    const k = (d * num) / (1000 * den);
    const nearest = Math.round(k);
    return (Math.abs(k - nearest) <= 1e-12 * Math.max(1, k) ? nearest : Math.ceil(k)) + 1;
};
/** A time that is not a duration (`NaN`, a string that does not parse) or not one of its kind. */
export class InvalidDuration extends /*#__PURE__*/ Schema.TaggedError()("InvalidDuration", {
    kind: /*#__PURE__*/ Schema.Literals(["clip", "offset", "loop"]),
    input: Schema.Unknown
}) {
    get message() {
        return `not a ${this.kind} duration: ${Predicate.isString(this.input) ? this.input : globalThis.String(this.input)}`;
    }
}
const fits = {
    clip: (ms) => Number.isFinite(ms) && ms >= 0,
    offset: Number.isFinite,
    loop: (ms) => ms >= 0
};
/**
 * A `Duration.Input` (`480`, `"480 millis"`, `"0.48 seconds"`, `Duration.millis(480)`, all the same) as milliseconds,
 * checked for its kind (`clip` unless given), or the error saying why not. A number is milliseconds. Parse once where
 * a time comes in, and carry the number inside. Plain.
 */
export const millis = (input, kind = "clip") => {
    const ms = Predicate.isNumber(input) ? Option.some(input) : Option.map(Duration.fromInput(input), Duration.toMillis);
    return Option.isSome(ms) && fits[kind](ms.value)
        ? Result.succeed(ms.value)
        : Result.fail(new InvalidDuration({ kind, input }));
};
/**
 * `millis` for a plain function that takes a time: the milliseconds, or `InvalidDuration` thrown, as
 * `Duration.fromInputUnsafe` throws on what does not parse. Every input is checked for its kind, a number too: a
 * negative clip length, `NaN` and (but for a loop) `Infinity` throw whether written as `-1` or as `"-1 millis"`.
 */
export const millisUnsafe = (input, kind = "clip") => Result.getOrThrow(millis(input, kind));
