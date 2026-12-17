/**
 * Joins: how one key state becomes the next. `fromSchema` reads a state's numbers off its Schema once, and its blend
 * mixes each number along the way (an angle, annotated, the short way round) and steps anything that isn't convex (an
 * integer, a literal, a string) at the middle, so a blended state always decodes. A spring and an arc are joins that
 * carry a velocity, and `struct` and `focus` join part of a state its own way. A join may say how long it takes, from
 * its own workings: a flight its time in the air, a spring its time to settle, a paced join its distance over a speed.
 * A key that gives no length takes it, and the planner fits it as it fits any key's.
 *
 * @since 1.0.0
 * @stability unstable
 */
import * as Mixes from "./internal/motion/mix.js";
export type { ArcOptions, PaceOptions, Point, SpringOptions } from "./internal/motion/mix.js";
export type { Blend, Inner, Join, Length, Mixer, Progress, Timed } from "./internal/motion/mix.js";
/**
 * The annotation for a number that turns: `Schema.Finite.annotate(Mix.angle)` blends the short way round, in degrees.
 * @stability unstable
 */
export declare const angle: {
    readonly "effect-diagram/Mix/blend": "angle";
};
/**
 * The annotation for a field that steps at the middle of a join, whatever it holds.
 * @stability unstable
 */
export declare const stepped: {
    readonly "effect-diagram/Mix/blend": "step";
};
/**
 * A state's numbers and its blend, read off its Schema's type once.
 * @stability unstable
 */
export declare const fromSchema: <S>(schema: import("effect/Schema").Codec<S, unknown>) => Mixes.Mixer<S>;
/**
 * The Schema's own join: its mix, eased by a curve (`ease-in-out` unless given).
 * @stability unstable
 */
export declare const join: <S>(mixer: Mixes.Mixer<S>, curve?: import( "./Motion.js").Curve) => Mixes.Join<S>;
/**
 * A state of the same shape with every number 0: no velocity.
 * @stability unstable
 */
export declare const still: <S>(mixer: Mixes.Mixer<S>, state: S) => S;
/**
 * A spring into the key, in closed form, from the velocity carried in, landing on the key exactly. Given `within`, it
 * says how long it takes: until every number has come within it of the key, from rest.
 *
 * ```ts
 * // A roll that takes as long as its spring takes to come within 0.8 px.
 * const roll = Mix.spring(Mix.fromSchema(Page.Point), { frequency: 1.6, damping: 1, within: 0.8 })
 * const key = Move.key(to, { join: roll, name: "arrive" })
 * ```
 * @stability unstable
 */
export declare const spring: typeof Mixes.spring;
/**
 * A flight under gravity (px a second squared): across at an even speed, on the one parabola through both keys in the
 * join's length, landing exactly; a flight split into keys follows one parabola through them all. Given a clearance
 * too, it says how long it takes: its time in the air with its top that far over the higher end, giving down to its
 * time with none, so a flight fitted into less room flies flatter. It names its top `apex`.
 *
 * ```ts
 * // A hop under 2,400 px/s² that clears the higher end by 60 px, for as long as that takes.
 * const hop = Move.key(landed, { join: Mix.arc({ gravity: 2400, clear: 60 }), name: "touchdown" })
 * ```
 * @stability unstable
 */
export declare const arc: typeof Mixes.arc;
/**
 * A join that takes longer the farther it goes: `base`, and a second more for every `speed` of distance, held between
 * `least` and `most`. It moves as the join it is given does.
 *
 * ```ts
 * // A zip into place: 120 ms, and 0.3 ms more for every px, from 150 to 600 ms.
 * const zip = Mix.paced(Mix.join(mixer), { base: 120, speed: 10000 / 3, least: 150, most: 600, distance })
 * ```
 * @stability unstable
 */
export declare const paced: <S, R>(join: Mixes.Join<S, R>, options: Mixes.PaceOptions<S>) => Mixes.Timed<S, R>;
/**
 * A join with the part an Optic lens reaches joined its own way.
 * @stability unstable
 */
export declare const focus: <S, A, R, R2>(base: Mixes.Join<S, R>, lens: import("effect/Optic").Lens<S, A>, inner: Mixes.Join<A, R2>) => Mixes.Join<S, R | R2>;
/**
 * A join with each field given joined its own way.
 * @stability unstable
 */
export declare const struct: <S extends object, R>(base: Mixes.Join<S, R>, fields: { readonly [K in keyof S]?: Mixes.Join<S[K], R>; }) => Mixes.Join<S, R>;
