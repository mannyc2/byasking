import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as Optic from "effect/Optic";
import * as Schema from "effect/Schema";
import type * as Motion from "./step.js";
/** Where a join is: the share of its time that has passed, its length, and the velocity it was handed. */
export interface Progress<S> {
    /** The share of the join's time that has passed, 0 to 1. */
    readonly share: number;
    /** The join's fitted length. */
    readonly length: Duration.Duration;
    /**
     * The velocity carried in from the join before, in the state's own shape: each number of it is how fast that number
     * of the state was changing, a second; all zero after a hold. Only a join that `carries` reads it.
     */
    readonly velocity: S;
}
/** How long a key's join takes: its natural length, and how far it may shrink or grow. */
export interface Length {
    readonly natural: Duration.Duration;
    readonly min: Duration.Duration;
    readonly max: Duration.Duration;
    /**
     * True when the key named no length: a move asks the key's join how long it takes. A field, so a copy of the length
     * keeps it.
     */
    readonly unsized?: boolean | undefined;
}
/** A moment inside a join: its name, and where it falls as a share of the join's fitted length, between 0 and 1. */
export interface Inner {
    /** What a line names it: `apex`, for a flight's top. */
    readonly name: string;
    /** Where it falls, as a share of the join's fitted length: strictly between 0 and 1 to be reported. */
    readonly share: number;
}
/**
 * How the key before becomes this one: the state a share of the way between them. An Effect, so a join may read what
 * drawing reads; anyone can write one with the power of the library's own.
 */
export interface Join<S, R = never> {
    readonly at: (from: S, to: S, progress: Progress<S>) => Effect.Effect<S, never, R>;
    /** Whether it takes the velocity the join before ended with (a spring does). */
    readonly carries: boolean;
    /**
     * How long it takes from one state to another, and how far that may give, when its own workings say: a flight's time
     * in the air, a spring's time to settle. A key that gives no length takes this one when its move is made.
     */
    readonly length?: ((from: S, to: S) => Length) | undefined;
    /**
     * Moments inside it, each at a share of the length it is fitted to: a flight's top. A line reports them as it does a
     * key's named moment, and a layer's keys named like them land on them.
     */
    readonly moments?: ((from: S, to: S, length: Duration.Duration) => ReadonlyArray<Inner>) | undefined;
}
/** A join that says how long it takes. */
export interface Timed<S, R = never> extends Join<S, R> {
    /** How long it takes from one state to another, and how far that may give. */
    readonly length: (from: S, to: S) => Length;
}
/** How a number of a state blends: along the way, the short way round a turn, or a step at the middle. */
export type Blend = "lerp" | "angle" | "step";
/**
 * A state's numbers, read off its Schema once: each number's path, how it blends, and the state's own blend, every
 * number along the way and everything else a step at the middle, so a blended state always decodes.
 */
export interface Mixer<S> {
    /** Each blended number of the state, by its path. */
    readonly paths: ReadonlyArray<ReadonlyArray<PropertyKey>>;
    /** How each number blends, in the order of `paths`. */
    readonly blends: ReadonlyArray<Blend>;
    /** Whether a value is a state: the Schema's guard. */
    readonly is: (u: unknown) => u is S;
    /** A state's numbers, in the order of `paths`. */
    readonly read: (state: S) => ReadonlyArray<number>;
    /** A state with these numbers in place of its own, in the order of `paths`. */
    readonly write: (state: S, numbers: ReadonlyArray<number>) => S;
    /** The state `share` of the way from `from` to `to`: exact at both ends. Plain. */
    readonly mix: (from: S, to: S, share: number) => S;
}
/**
 * Joins, derived from a state's Schema: every number blends along the way (an angle the short way round), and
 * anything that isn't convex (an integer, a literal, a string, an optional field) steps at the middle, so a blended
 * state always decodes. A spring and an arc are joins that carry a velocity; `struct` and `focus` join part of a state
 * its own way. A join may say how long it takes from one state to another (an arc its time in the air, a spring its time
 * to settle, `paced` its distance over a speed) and name moments inside it (an arc's top). The public `Mix` re-exports
 * these.
 */
/** The annotation that says how a number blends: `angle` (degrees, the short way round) or `step`. */
export declare const BLEND = "effect-diagram/Mix/blend";
/**
 * A state's numbers and its blend, read off its Schema's type once. A blend is checked by the Schema's guard, and a
 * step at the middle stands in for one that isn't a state, so `mix` only gives states.
 */
export declare const fromSchema: <S>(schema: Schema.Codec<S, unknown>) => Mixer<S>;
/** What a join says of its timing: how long it takes, and the moments inside it. */
type Timing<S> = Pick<Join<S, unknown>, "length" | "moments">;
/** A join's timing, read on a part of the state its own: through `get`. */
export declare const timingOf: <S, A>(join: Pick<Join<A, unknown>, "length" | "moments">, get: (s: S) => A) => Timing<S>;
/** A state whose every number is 0: no velocity. */
export declare const still: <S>(mixer: Mixer<S>, state: S) => S;
/**
 * The velocity, a second, of a state that was `a` `dt` ms before it is `b` (a backward difference), in the state's
 * shape: what a join carries on and what a live replan keeps.
 */
export declare const velocity: <S>(mixer: Mixer<S>, a: S, b: S, dt: number) => S;
/** The Schema's own join: its mix, eased by `curve` (`ease-in-out` unless given). It carries nothing. */
export declare const join: <S>(mixer: Mixer<S>, curve?: Motion.Curve) => Join<S>;
/** A spring's numbers: how fast it rings (Hz) and how much it is damped (1 settles without overshoot). */
export interface SpringOptions {
    readonly frequency?: number | undefined;
    readonly damping?: number | undefined;
    /**
     * How near the key it must come for its length to be over, as a distance over the state's own numbers (px, for a
     * point): given it, the spring says how long it takes from rest to come within it of the key and stay. None unless
     * given.
     */
    readonly within?: number | undefined;
    /**
     * Whether it takes the velocity the join before ended with. Yes unless given; no for a spring from rest, so a
     * velocity carried in can't drive it through what it settles on.
     */
    readonly carries?: boolean | undefined;
}
/**
 * A spring into the key, in closed form, from the velocity carried in: it rings past the key and settles, and what is
 * left of it at the end of its length is taken out along the way, so it lands on the key exactly. Given `within`, it
 * says how long it takes: until the state has come within that distance of the key, from rest. Every number of it
 * falls by the same share, so the distance does too.
 */
export declare function spring<S>(mixer: Mixer<S>, options: SpringOptions & {
    readonly within: number;
}): Timed<S>;
export declare function spring<S>(mixer: Mixer<S>, options?: SpringOptions): Join<S>;
/** A point of a state, by its two numbers. */
export interface Point {
    readonly x: number;
    readonly y: number;
}
/** A flight's numbers: its gravity (px a second squared, down the page), and how far its top clears the higher end. */
export interface ArcOptions {
    /** In px a second squared, down the page. */
    readonly gravity: number;
    /** In px over the higher of the two ends: 0 for a fall from rest, or a hop onto a part as high as its top. */
    readonly clear: number;
}
/**
 * A flight under gravity (px a second squared, down the page): across at an even speed, on the one parabola that
 * leaves the first key and lands on the second in the join's length exactly. A long join rises to a top between them;
 * a short one that falls further than a fall from rest could is part of a fall already under way, its top before its
 * start, so a flight split into keys (at its top, or through a spin) follows one parabola through all of them.
 *
 * Given a clearance as well, it says how long it takes: its time in the air with its top that far over the higher end,
 * giving down to its time with no clearance at all, so a flight fitted into less room flies flatter. It names its top
 * `apex` when that falls between its two ends.
 */
export declare function arc(options: ArcOptions): Timed<Point>;
export declare function arc(gravity: number): Join<Point>;
/** How a paced join takes longer the farther it goes. */
export interface PaceOptions<S> {
    /** How far it goes from one state to another, in the unit `speed` is given in: px, for a point. */
    readonly distance: (from: S, to: S) => number;
    /** How fast it goes: a second longer for every `speed` of distance. */
    readonly speed: number;
    /** What it takes on top, however short the way. None unless given. */
    readonly base?: Duration.Input | undefined;
    /** The least it takes, however short the way. None unless given. */
    readonly least?: Duration.Input | undefined;
    /** The most it takes, however long the way. No limit unless given. */
    readonly most?: Duration.Input | undefined;
}
/**
 * A join that takes longer the farther it goes: `base`, and a second more for every `speed` of distance, held between
 * `least` and `most`, as the camera and the page's scroll pace their own moves. It moves as `join` does.
 */
export declare const paced: <S, R>(join: Join<S, R>, options: PaceOptions<S>) => Timed<S, R>;
/** `base`, with the part of the state an Optic lens reaches joined by `inner`: as long as the longer of the two says. */
export declare const focus: <S, A, R, R2>(base: Join<S, R>, lens: Optic.Lens<S, A>, inner: Join<A, R2>) => Join<S, R | R2>;
/** `base`, with each field given here joined its own way: as long as the longest of them says. */
export declare const struct: <S extends object, R>(base: Join<S, R>, fields: { readonly [K in keyof S]?: Join<S[K], R>; }) => Join<S, R>;
export {};
