/**
 * Moves as values: key states one after another, each with the length of the join into it and how far that length
 * may give, a name where a fact may pin it, and the join that blends into it. A move of part of a state is lifted into
 * the whole through an Optic lens, and a layer's move runs alongside the body's. The public `Move` re-exports these.
 */
import * as Array from "effect/Array";
import * as Duration from "effect/Duration";
import type * as Optic from "effect/Optic";
import { type Join } from "./mix.js";
import type { Focus, Key, Layer, Length, Move } from "./scriptTypes.js";
/** A join's length: `natural`, giving down to `min` and up to `max`, each `natural` unless given. */
export declare const length: (natural: Duration.Input, bounds?: {
    readonly min?: Duration.Input | undefined;
    readonly max?: Duration.Input | undefined;
}) => Length;
/** What a key may say besides its state. */
export interface KeyOptions<S, R> {
    /** A moment: what a fact pins (`contact`, `touchdown`), and what an accent or a sound hangs on. */
    readonly name?: string | undefined;
    /**
     * The join into it: a `Length`, or a duration that gives no further. Unless given, its join's own, when the join says
     * how long it takes (an arc, a spring that settles, a paced join), and else none.
     */
    readonly length?: Length | Duration.Input | undefined;
    /** How the key before becomes this one; the actor's own blend unless given. */
    readonly join?: Join<S, R> | undefined;
    /** The actor's named point that matters at this key: what touches at a contact. */
    readonly point?: string | undefined;
    /** Frames the line's time stops for once the key is reached: a hit-stop. */
    readonly freeze?: number | undefined;
}
/** A key state of a move. */
export declare const key: <S, R = never>(state: S, options?: KeyOptions<S, R>) => Key<S, R>;
/** A move from a state through its keys, the last the state it goes to. */
export declare const make: <S, R = never>(from: S, keys: Array.NonEmptyReadonlyArray<Key<S, R>>) => Move<S, R>;
/** A move that goes nowhere: one key, the state itself, at no length. */
export declare const still: <S>(state: S) => Move<S>;
/** Whether a move goes nowhere: every key at no length, with no hit-stop. */
export declare const isStill: <S, R>(move: Move<S, R>) => boolean;
/** Where a move's body ends: its last key, without its layers. */
export declare const bodyEnd: <S, R>(move: Move<S, R>) => S;
/** The state a move ends on: its body's last key, with each layer's last part laid over it. */
export declare const end: <S, R>(move: Move<S, R>) => S;
/** One move, then another from where it ends. */
export declare const andThen: {
    <S, R2>(that: Move<S, R2>): <R>(self: Move<S, R>) => Move<S, R | R2>;
    <S, R, R2>(self: Move<S, R>, that: Move<S, R2>): Move<S, R | R2>;
};
/** A move with a layer's move running alongside it, on the layer's own track. */
export declare const alongside: {
    <S, R2>(layer: Layer<S, R2>): <R>(self: Move<S, R>) => Move<S, R | R2>;
    <S, R, R2>(self: Move<S, R>, layer: Layer<S, R2>): Move<S, R | R2>;
};
/** A move whose key named `name` holds the line's time for `frames` frames once reached: a hit-stop. */
export declare const freeze: {
    (name: string, frames: number): <S, R>(self: Move<S, R>) => Move<S, R>;
    <S, R>(self: Move<S, R>, name: string, frames: number): Move<S, R>;
};
/** A move of part of a state, lifted into the whole through an Optic lens, the rest of the state `base`'s. */
export declare const focus: {
    <S, A>(lens: Optic.Lens<S, A>, base: S): <R>(self: Move<A, R>) => Move<S, R>;
    <S, A, R>(self: Move<A, R>, lens: Optic.Lens<S, A>, base: S): Move<S, R>;
};
/** A track of part of a state, reached by an Optic lens, named for Problems. */
export declare const track: <S, A>(lens: Optic.Lens<S, A>, name: string) => Focus<S>;
/** A layer's move: keys of the whole state, of which only the track's part is taken. */
export declare const layer: <S, R>(focus: Focus<S>, keys: Array.NonEmptyReadonlyArray<Key<S, R>>) => Layer<S, R>;
/** The natural length of a move's keys up to and including `upTo`, hit-stops counted, in ms. */
export declare const naturalUpTo: <S, R>(move: Move<S, R>, upTo: number, frame: number) => number;
