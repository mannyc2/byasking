/**
 * A player: a timeline playing live, in a scope (spec 03 §3.6). It plays on the `FrameClock` (60 frames a second on
 * the `Clock` unless a layer says otherwise, so a `TestClock` drives it in a test), keeps its state in a
 * `SubscriptionRef` (`idle`, `playing`, `paused`, `settled`; where it is, how long, how fast), sends every frame to every
 * reader of `frames` and what happens (a clip started, a label reached, an interrupt, the end) to every reader of
 * `events`. It can be played, paused, sought, sped up or slowed, grown (`append`) and cut into (`interrupt`): what
 * plays next starts from the scene on screen, each mark's velocity carried (position, opacity, rotation, scale and
 * colour), so nothing jumps or kinks. With `Preferences` asking for less motion, it draws the timeline's reduced form.
 * When its scope closes, its fiber stops and its streams end: nothing is left running.
 *
 * It replaces `Motion.live`: a live timeline's `append` and `interrupt`, with a scope instead of `close`.
 *
 * @since 1.0.0
 * @stability unstable
 */
import type * as Scene from "@effect-diagram/scene/Scene";
import type * as Viewport from "@effect-diagram/scene/Viewport";
import type * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import type * as Inspectable from "effect/Inspectable";
import type * as Pipeable from "effect/Pipeable";
import type * as Scope from "effect/Scope";
import * as Stream from "effect/Stream";
import * as SubscriptionRef from "effect/SubscriptionRef";
import type * as Motion from "./internal/motion/step.js";
import { type Clip } from "./internal/motion/step.js";
export declare const TypeId: "~effect-diagram/motion/Player";
export type TypeId = typeof TypeId;
/** Where a player is: not started, playing, paused, or at its end; its time and length in ms, and its rate. */
export interface PlaybackState {
    readonly status: "idle" | "playing" | "paused" | "settled";
    readonly timeMs: number;
    readonly durationMs: number;
    readonly rate: number;
}
/** What a player reports as it plays: a clip started, a label reached, an interrupt, the end. */
export type PlayerEvent = {
    readonly _tag: "Started";
    readonly clipId: string;
    readonly timeMs: number;
} | {
    readonly _tag: "LabelReached";
    readonly label: string;
    readonly timeMs: number;
} | {
    readonly _tag: "Interrupted";
    readonly timeMs: number;
} | {
    readonly _tag: "Settled";
    readonly timeMs: number;
};
/** A timeline playing live, in a scope. */
export interface Player extends Pipeable.Pipeable, Inspectable.Inspectable {
    readonly [TypeId]: TypeId;
    readonly state: SubscriptionRef.SubscriptionRef<PlaybackState>;
    /** Every frame drawn from when it is read (the last one first), to every reader; it ends with the scope. */
    readonly frames: Stream.Stream<Scene.Scene>;
    /** What happens from when it is read, to every reader; it ends with the scope. */
    readonly events: Stream.Stream<PlayerEvent>;
    readonly play: Effect.Effect<void>;
    readonly pause: Effect.Effect<void>;
    readonly seek: (time: Duration.Input) => Effect.Effect<void>;
    /** Plays `rate` times as fast (negative plays backward); a rate that isn't a number is ignored. */
    readonly setRate: (rate: number) => Effect.Effect<void>;
    /** Adds a clip or a timeline after what is queued; a settled player plays on into it. */
    readonly append: (clip: Clip | Motion.Timeline) => Effect.Effect<void>;
    /**
     * Cuts in: what plays next starts from the scene on screen, each mark's velocity carried. `initialVelocity`, by mark
     * id, sets it instead, per second: `[x, y, opacity, rotation, scale]`, then `[L, a, b]` of its fill.
     */
    readonly interrupt: (clip: Clip | Motion.Timeline, options?: {
        readonly initialVelocity?: ReadonlyMap<string, ReadonlyArray<number>> | undefined;
    }) => Effect.Effect<void>;
    /** Completes once the player is at its end, or once its scope closes (it will never get there then). */
    readonly awaitSettled: Effect.Effect<void>;
}
/** Whether a value is a player. */
export declare const isPlayer: (u: unknown) => u is Player;
/**
 * A player for `initial` (nothing unless given), in the scope: playing from its start unless `autoplay` is false,
 * every scene in `viewport` when given, with the presets `Motion.register` offers.
 */
export declare const make: (initial?: Clip | Motion.Timeline, options?: {
    readonly viewport?: Viewport.Viewport | undefined;
    readonly autoplay?: boolean | undefined;
}) => Effect.Effect<Player, never, Scope.Scope>;
