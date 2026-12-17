/**
 * The camera and the page's scroll, as `View` shares them with its implementation: a view (where the camera looks and
 * how far in), the camera's facts, and the settings a film's camera and scroll are written with once. `View`
 * re-exports these.
 */
import type * as Array from "effect/Array";
import type * as Duration from "effect/Duration";
import * as Schema from "effect/Schema";
import type { Cast } from "./filmTypes.js";
import { Box } from "./pageTypes.js";
import type { Line } from "./scriptTypes.js";
import type * as Motion from "./step.js";
/** Where the camera looks: the middle of what it shows, in the page's space, and how far in (1 shows the frame). */
export declare const View: Schema.Struct<{
    readonly x: Schema.Finite;
    readonly y: Schema.Finite;
    readonly zoom: Schema.Finite;
}>;
export type View = typeof View.Type;
/** What a camera looks at: the action, the whole page, some of its parts (or the actors it watches), or a box. */
export declare const Shot: Schema.Union<readonly [Schema.Literals<readonly ["action", "page"]>, Schema.NonEmptyArray<Schema.String>, Schema.Struct<{
    readonly x: Schema.Finite;
    readonly y: Schema.Finite;
    readonly width: Schema.Finite;
    readonly height: Schema.Finite;
}>]>;
export type Shot = typeof Shot.Type;
/** The camera looks at something from then on, arriving when its time says. A state. */
export declare const LookedAt: Schema.Struct<{
    readonly _tag: Schema.tag<"LookedAt">;
    readonly at: Schema.Union<readonly [Schema.Literals<readonly ["action", "page"]>, Schema.NonEmptyArray<Schema.String>, Schema.Struct<{
        readonly x: Schema.Finite;
        readonly y: Schema.Finite;
        readonly width: Schema.Finite;
        readonly height: Schema.Finite;
    }>]>;
    readonly by: Schema.optionalKey<Schema.String>;
    readonly id: Schema.optionalKey<Schema.String>;
}>;
export type LookedAt = typeof LookedAt.Type;
/** The camera keeps a moving part in frame: an actor it watches, by its line's name, or a part of the page. */
export declare const Followed: Schema.Struct<{
    readonly _tag: Schema.tag<"Followed">;
    readonly part: Schema.String;
    readonly by: Schema.optionalKey<Schema.String>;
    readonly id: Schema.optionalKey<Schema.String>;
}>;
export type Followed = typeof Followed.Type;
/** The camera's facts: one tagged union of Schemas. */
export declare const Fact: Schema.toTaggedUnion<"_tag", readonly [Schema.Struct<{
    readonly _tag: Schema.tag<"LookedAt">;
    readonly at: Schema.Union<readonly [Schema.Literals<readonly ["action", "page"]>, Schema.NonEmptyArray<Schema.String>, Schema.Struct<{
        readonly x: Schema.Finite;
        readonly y: Schema.Finite;
        readonly width: Schema.Finite;
        readonly height: Schema.Finite;
    }>]>;
    readonly by: Schema.optionalKey<Schema.String>;
    readonly id: Schema.optionalKey<Schema.String>;
}>, Schema.Struct<{
    readonly _tag: Schema.tag<"Followed">;
    readonly part: Schema.String;
    readonly by: Schema.optionalKey<Schema.String>;
    readonly id: Schema.optionalKey<Schema.String>;
}>]>;
export type Fact = typeof Fact.Type;
/**
 * How long a move of the camera takes: `base`, and longer the farther it pans (in frame widths a second) or zooms (in
 * doublings a second), along `curve`.
 * @stability unstable
 */
export interface Pace {
    /** The least a move takes. The library's blend length (400 ms) unless given. */
    readonly base?: Duration.Input | undefined;
    /** How fast it pans, in frame widths a second. 1 unless given. */
    readonly pan?: number | undefined;
    /** How fast it zooms, in doublings a second. 1 unless given. */
    readonly zoom?: number | undefined;
    /** The curve it moves along. `ease-in-out` unless given. */
    readonly curve?: Motion.Curve | undefined;
}
/**
 * How the camera frames what it must show and moves between views.
 * @stability unstable
 */
export interface Framing {
    /** How far it may zoom: from `min` (1: never wider than the frame) to `max` (the capture's headroom). 1 to 1 unless given: a camera that only pans. */
    readonly zoom?: {
        readonly min?: number | undefined;
        readonly max?: number | undefined;
    } | undefined;
    /** Room kept round what it frames, in the page's px. None unless given. */
    readonly padding?: number | undefined;
    /** The part of the frame what it frames is fitted into (a safe area), in the frame's px. The whole frame unless given. */
    readonly focus?: Box | undefined;
    readonly pace?: Pace | undefined;
}
/**
 * How the camera answers a press with force: an impulse that dies away over `length`, in closed form.
 * @stability unstable
 */
export interface Shake {
    /** The least force that shakes it: the contact's speed, in px a second. */
    readonly threshold: number;
    /** How far it shakes, in the frame's px, for each px a second of force. */
    readonly amount: number;
    /** The most it shakes, in the frame's px. No limit unless given. */
    readonly most?: number | undefined;
    /** How long it takes to die away. */
    readonly length: Duration.Input;
    /** How fast it shakes, in Hz. */
    readonly frequency: number;
}
/**
 * A film's camera, written once: how it frames and moves, what it watches, how long after an actor lands it settles,
 * and how it answers a press with force. Nobody writes a view, a camera key or a shake at a time.
 * @stability unstable
 */
export interface CameraOptions<R = never> extends Framing {
    /** The actors it watches: what the action and a followed actor are read from. */
    readonly watching?: ReadonlyArray<Cast<R>> | undefined;
    /** The page's scroll: where the whole page is at a time. A page that doesn't scroll unless given. */
    readonly scroll?: Line<number, R> | undefined;
    /** What the film opens on: some of the page's parts, or a view. The whole page unless given. */
    readonly opening?: Array.NonEmptyReadonlyArray<string> | View | undefined;
    /** How long after an actor lands the camera's move to the next view of the action settles. None unless given. */
    readonly lag?: Duration.Input | undefined;
    /** How far back a followed actor's path is smoothed over. None unless given. */
    readonly smooth?: Duration.Input | undefined;
    /** How it answers a press with force. Never unless given. */
    readonly shake?: Shake | undefined;
}
/**
 * The page's scroll as an actor: where a part comes to rest in the frame, and how long a scroll takes.
 * @stability unstable
 */
export interface ScrollerOptions {
    /**
     * Where the part a `Scrolled` fact names comes to rest: its top at the frame's top (`start`), its middle in the
     * middle, its bottom at the bottom, or by the least scroll that shows it (`nearest`). `start` unless given, as a
     * browser scrolls a part into view.
     */
    readonly align?: "start" | "center" | "end" | "nearest" | undefined;
    /** Room kept between the part and the frame's edge, in px. None unless given. */
    readonly margin?: number | undefined;
    /** The most the page scrolls: its height less the frame's. No limit unless given. */
    readonly most?: number | undefined;
    /** How long a scroll takes: `base`, longer by a second for each `speed` px it goes, along `curve`. */
    readonly pace?: {
        /** The least a scroll takes. The library's blend length (400 ms) unless given. */
        readonly base?: Duration.Input | undefined;
        /** How fast it goes, in px a second. 1,500 unless given. */
        readonly speed?: number | undefined;
        readonly curve?: Motion.Curve | undefined;
    } | undefined;
}
