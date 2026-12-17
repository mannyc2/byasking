/**
 * Moves: the key states between two states, each with the length of the join into it and how far that length may
 * give, a name a fact may pin, the join that blends into it, the point that touches there and a hit-stop. A move of
 * part of a state is lifted into the whole through an Optic lens; a layer's move runs alongside the body's on a
 * track of its own. A manner gives moves; the planner fits and places them.
 *
 * @since 1.0.0
 * @stability unstable
 */
import * as Moves from "./internal/motion/move.js";
export type { KeyOptions } from "./internal/motion/move.js";
export type { Focus, Key, Layer, Length, Move } from "./internal/motion/scriptTypes.js";
/**
 * A join's length: `natural`, giving down to `min` and up to `max`, each `natural` unless given.
 * @stability unstable
 */
export declare const length: (natural: import("effect/Duration").Input, bounds?: {
    readonly min?: import("effect/Duration").Input | undefined;
    readonly max?: import("effect/Duration").Input | undefined;
}) => import( "./Script.js").Length;
/**
 * A key state of a move, with its name, length, join, point and hit-stop.
 * @stability unstable
 */
export declare const key: <S, R = never>(state: S, options?: Moves.KeyOptions<S, R>) => import( "./Script.js").Key<S, R>;
/**
 * A move from a state through its keys, the last the state it goes to.
 * @stability unstable
 */
export declare const make: <S, R = never>(from: S, keys: import("effect/Array").NonEmptyReadonlyArray<import( "./Script.js").Key<S, R>>) => import( "./Script.js").Move<S, R>;
/**
 * A move that goes nowhere: one key, the state itself, at no length.
 * @stability unstable
 */
export declare const still: <S>(state: S) => import( "./Script.js").Move<S>;
/**
 * Whether a move goes nowhere.
 * @stability unstable
 */
export declare const isStill: <S, R>(move: import( "./Script.js").Move<S, R>) => boolean;
/**
 * The state a move ends on.
 * @stability unstable
 */
export declare const end: <S, R>(move: import( "./Script.js").Move<S, R>) => S;
/**
 * One move, then another from where it ends.
 * @stability unstable
 */
export declare const andThen: {
    <S, R2>(that: import( "./Script.js").Move<S, R2>): <R>(self: import( "./Script.js").Move<S, R>) => import( "./Script.js").Move<S, R | R2>;
    <S, R, R2>(self: import( "./Script.js").Move<S, R>, that: import( "./Script.js").Move<S, R2>): import( "./Script.js").Move<S, R | R2>;
};
/**
 * A move with a layer's move alongside it, on the layer's own track.
 * @stability unstable
 */
export declare const alongside: {
    <S, R2>(layer: import( "./Script.js").Layer<S, R2>): <R>(self: import( "./Script.js").Move<S, R>) => import( "./Script.js").Move<S, R | R2>;
    <S, R, R2>(self: import( "./Script.js").Move<S, R>, layer: import( "./Script.js").Layer<S, R2>): import( "./Script.js").Move<S, R | R2>;
};
/**
 * A move whose named key holds the line's time for so many frames once reached: a hit-stop.
 * @stability unstable
 */
export declare const freeze: {
    (name: string, frames: number): <S, R>(self: import( "./Script.js").Move<S, R>) => import( "./Script.js").Move<S, R>;
    <S, R>(self: import( "./Script.js").Move<S, R>, name: string, frames: number): import( "./Script.js").Move<S, R>;
};
/**
 * A move of part of a state, lifted into the whole through an Optic lens.
 * @stability unstable
 */
export declare const focus: {
    <S, A>(lens: import("effect/Optic").Lens<S, A>, base: S): <R>(self: import( "./Script.js").Move<A, R>) => import( "./Script.js").Move<S, R>;
    <S, A, R>(self: import( "./Script.js").Move<A, R>, lens: import("effect/Optic").Lens<S, A>, base: S): import( "./Script.js").Move<S, R>;
};
/**
 * A track for part of a state, reached by an Optic lens: what a layer's moves run on.
 * @stability unstable
 */
export declare const track: <S, A>(lens: import("effect/Optic").Lens<S, A>, name: string) => import( "./Script.js").Focus<S>;
/**
 * A layer's move on a track.
 * @stability unstable
 */
export declare const layer: <S, R>(focus: import( "./Script.js").Focus<S>, keys: import("effect/Array").NonEmptyReadonlyArray<import( "./Script.js").Key<S, R>>) => import( "./Script.js").Layer<S, R>;
