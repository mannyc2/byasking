import * as Duration from "effect/Duration";
import type * as Optic from "effect/Optic";
import type { Join } from "./mix.js";
import { type Manner } from "./scriptTypes.js";
/** How long the thesis's blend takes unless told: Motion's own default for a change. */
export declare const BLEND_LENGTH = 400;
/**
 * The thesis's blend: one key, the state it goes to, joined by `join` (the Schema's own unless given), for `length`
 * (the join's own when it says how long it takes, else the library's blend length). Between two equal states it is
 * still: nothing to blend takes no time.
 */
export declare const blend: <S, R = never>(options?: {
    readonly length?: Duration.Input | undefined;
    readonly join?: Join<S, R> | undefined;
}) => Manner<S, R>;
/** The first manner that gives a move; the second is tried when the first fails with a `ScriptError`. */
export declare const orElse: {
    <S, R2>(that: Manner<S, R2>): <R>(self: Manner<S, R>) => Manner<S, R | R2>;
    <S, R, R2>(self: Manner<S, R>, that: Manner<S, R2>): Manner<S, R | R2>;
};
/** Ways of moving by name: a fact's `by` picks one, an unknown one fails, and with none asked `otherwise` runs. */
export declare const by: <S, R>(ways: Readonly<Record<string, Manner<S, R>>>, otherwise: Manner<S, R>) => Manner<S, R>;
/** What a layer's move takes unless told: a quick blend. */
export declare const LAYER_LENGTH = 200;
/**
 * A layer of the state that blends in alongside whatever runs: the manner moves the body with the layer's part held
 * as it was, and the part blends on its own track, from its fact's time, by `join` (the Schema's own unless given), for
 * `length` (the join's own when it says how long it takes, else a quick blend's).
 */
export declare const alongside: {
    <S, A, R2 = never>(lens: Optic.Lens<S, A>, options?: {
        readonly name?: string | undefined;
        readonly length?: Duration.Input | undefined;
        readonly join?: Join<S, R2> | undefined;
    }): <R>(self: Manner<S, R>) => Manner<S, R | R2>;
    <S, R, A, R2 = never>(self: Manner<S, R>, lens: Optic.Lens<S, A>, options?: {
        readonly name?: string | undefined;
        readonly length?: Duration.Input | undefined;
        readonly join?: Join<S, R2> | undefined;
    }): Manner<S, R | R2>;
};
/** A named state of a route, and how to tell whether a state is at it. */
export interface Stop<S> {
    readonly name: string;
    readonly state: S;
}
/**
 * A route through a character's named states: from the stop nearest the state it is in to the stop nearest the one it
 * goes to, the shortest way by the edges' costs (`Graph.dijkstra`), each edge its own manner. With no route, or a stop
 * it can't name, it fails `Unreachable`.
 */
export declare const route: <S, R>(options: {
    readonly stops: ReadonlyArray<Stop<S>>;
    readonly edges: ReadonlyArray<{
        readonly from: string;
        readonly to: string;
        readonly cost: number;
        readonly manner: Manner<S, R>;
    }>;
    readonly nearest: (state: S) => string;
}) => Manner<S, R>;
