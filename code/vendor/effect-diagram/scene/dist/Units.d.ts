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
import type * as Optic from "effect/Optic";
import * as Option from "effect/Option";
import * as Result from "effect/Result";
import * as Schema from "effect/Schema";
/**
 * A length on the screen, in CSS pixels: what a pointer reports and a host draws at.
 * @stability unstable
 */
export interface ScreenPx extends Newtype.Newtype<"effect-diagram/ScreenPx", number> {
}
/**
 * A length in the scene's own space, before the camera's zoom.
 * @stability unstable
 */
export interface WorldPx extends Newtype.Newtype<"effect-diagram/WorldPx", number> {
}
/**
 * A span of time in milliseconds.
 * @stability unstable
 */
export interface Ms extends Newtype.Newtype<"effect-diagram/Ms", number> {
}
/**
 * A count of frames.
 * @stability unstable
 */
export interface Tick extends Newtype.Newtype<"effect-diagram/Tick", number> {
}
/**
 * A mark's id in a scene.
 * @stability unstable
 */
export interface MarkId extends Newtype.Newtype<"effect-diagram/MarkId", string> {
}
/**
 * A group's id in a scene.
 * @stability unstable
 */
export interface GroupId extends Newtype.Newtype<"effect-diagram/GroupId", string> {
}
/**
 * Wraps a number as a screen length (`set`) and unwraps one (`get`).
 * @stability unstable
 */
export declare const ScreenPx: Optic.Iso<ScreenPx, number>;
/**
 * Wraps a number as a world length (`set`) and unwraps one (`get`).
 * @stability unstable
 */
export declare const WorldPx: Optic.Iso<WorldPx, number>;
/**
 * Wraps a number as milliseconds (`set`) and unwraps them (`get`).
 * @stability unstable
 */
export declare const Ms: Optic.Iso<Ms, number>;
/**
 * Wraps a number as a frame count (`set`) and unwraps one (`get`).
 * @stability unstable
 */
export declare const Tick: Optic.Iso<Tick, number>;
/**
 * Wraps a string as a mark's id (`set`) and unwraps one (`get`).
 * @stability unstable
 */
export declare const MarkId: Optic.Iso<MarkId, string>;
/**
 * Wraps a string as a group's id (`set`) and unwraps one (`get`).
 * @stability unstable
 */
export declare const GroupId: Optic.Iso<GroupId, string>;
/**
 * The number or string inside any of these.
 * @stability unstable
 */
export declare const value: <N extends Newtype.Newtype.Any>(newtype: N) => Newtype.Newtype.Carrier<N>;
/**
 * A world length on the screen at a zoom (screen pixels per world pixel).
 * @stability unstable
 */
export declare const toScreen: (length: WorldPx, zoom: number) => ScreenPx;
/**
 * A screen length in the world at a zoom (screen pixels per world pixel).
 * @stability unstable
 */
export declare const toWorld: (length: ScreenPx, zoom: number) => WorldPx;
/**
 * Frames at a rate (frames a second) as milliseconds.
 * @stability unstable
 */
export declare const ticksToMs: (ticks: Tick, fps: number) => Ms;
/**
 * What a time is for, which says what it may be: a clip's length (`clip`) is finite and at least 0, an offset
 * (`offset`) is finite and may be negative, and only a loop's length (`loop`) may be `Infinity`.
 */
export type DurationKind = "clip" | "offset" | "loop";
/**
 * Frames a second: a whole number (`30`), or the ratio of two (`[30000, 1001]` for 29.97 exactly), so a frame's time
 * is worked out from whole numbers and no error builds up from frame to frame. What a timeline is sampled at, a frame
 * clock ticks at and a video is filmed at.
 */
export type Fps = number | readonly [num: number, den: number];
/**
 * A rate as its two whole parts, when it is one: both finite and above zero. None for any other, so each caller says
 * what an unusable rate means (a motion signal fails, a film takes its default). Total: any value may be asked.
 */
export declare const fpsRatio: (fps: Fps) => Option.Option<readonly [num: number, den: number]>;
/**
 * The time of frame `frame` (rounded to a whole frame) at a rate whose parts are above zero, in ms:
 * `frame × 1000 × den / num`, one division, so 29.97 never drifts.
 */
export declare const frameTime: (frame: number, fps: Fps) => number;
/**
 * How many frames show `[0, durationMs]` at a rate whose parts are above zero: frame 0 to the first at or past the
 * end, which shows the end. A length that is a frame's own time (`frameTime`), off by the division's rounding, ends
 * on that frame, not the next; a length that is not finite or not above zero is one frame.
 */
export declare const frameCount: (durationMs: number, fps: Fps) => number;
declare const InvalidDuration_base: Schema.Class<InvalidDuration, Schema.TaggedStruct<"InvalidDuration", {
    readonly kind: Schema.Literals<readonly ["clip", "offset", "loop"]>;
    readonly input: Schema.Unknown;
}>, import("effect/Cause").YieldableError & {
    readonly "~effect-diagram/scene/InvalidDuration": unique symbol;
}>;
/** A time that is not a duration (`NaN`, a string that does not parse) or not one of its kind. */
export declare class InvalidDuration extends /*#__PURE__*/ InvalidDuration_base {
    get message(): string;
}
/**
 * A `Duration.Input` (`480`, `"480 millis"`, `"0.48 seconds"`, `Duration.millis(480)`, all the same) as milliseconds,
 * checked for its kind (`clip` unless given), or the error saying why not. A number is milliseconds. Parse once where
 * a time comes in, and carry the number inside. Plain.
 */
export declare const millis: (input: Duration.Input, kind?: DurationKind) => Result.Result<number, InvalidDuration>;
/**
 * `millis` for a plain function that takes a time: the milliseconds, or `InvalidDuration` thrown, as
 * `Duration.fromInputUnsafe` throws on what does not parse. Every input is checked for its kind, a number too: a
 * negative clip length, `NaN` and (but for a loop) `Infinity` throw whether written as `-1` or as `"-1 millis"`.
 */
export declare const millisUnsafe: (input: Duration.Input, kind?: DurationKind) => number;
export {};
