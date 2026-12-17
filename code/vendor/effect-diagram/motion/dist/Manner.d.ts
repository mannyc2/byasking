/**
 * Manners: how an actor goes from any of its states to any other, as an Effect of the two states and the room the
 * scene leaves. They compose as Effects do: the first that gives a move with the next tried on a `ScriptError`, a way
 * asked for by name, a layer that blends in alongside whatever runs, and a route through named states.
 *
 * @since 1.0.0
 * @stability unstable
 */
import * as Manners from "./internal/motion/manner.js";
export type { Stop } from "./internal/motion/manner.js";
export type { Manner, Room } from "./internal/motion/scriptTypes.js";
/**
 * The thesis's blend: one key, the state it goes to, joined by the Schema's own mix unless given a join.
 * @stability unstable
 */
export declare const blend: <S, R = never>(options?: {
    readonly length?: import("effect/Duration").Input | undefined;
    readonly join?: import( "./Mix.js").Join<S, R> | undefined;
}) => import( "./Script.js").Manner<S, R>;
/**
 * The first manner that gives a move; the second is tried when the first fails.
 * @stability unstable
 */
export declare const orElse: {
    <S, R2>(that: import( "./Script.js").Manner<S, R2>): <R>(self: import( "./Script.js").Manner<S, R>) => import( "./Script.js").Manner<S, R | R2>;
    <S, R, R2>(self: import( "./Script.js").Manner<S, R>, that: import( "./Script.js").Manner<S, R2>): import( "./Script.js").Manner<S, R | R2>;
};
/**
 * Ways of moving by name: a fact's `by` picks one, an unknown one fails `UnknownWay`.
 * @stability unstable
 */
export declare const by: <S, R>(ways: Readonly<Record<string, import( "./Script.js").Manner<S, R>>>, otherwise: import( "./Script.js").Manner<S, R>) => import( "./Script.js").Manner<S, R>;
/**
 * A layer of the state, reached by an Optic lens, that blends in alongside whatever runs, on its own track.
 * @stability unstable
 */
export declare const alongside: {
    <S, A, R2 = never>(lens: import("effect/Optic").Lens<S, A>, options?: {
        readonly name?: string | undefined;
        readonly length?: import("effect/Duration").Input | undefined;
        readonly join?: import( "./Mix.js").Join<S, R2> | undefined;
    }): <R>(self: import( "./Script.js").Manner<S, R>) => import( "./Script.js").Manner<S, R | R2>;
    <S, R, A, R2 = never>(self: import( "./Script.js").Manner<S, R>, lens: import("effect/Optic").Lens<S, A>, options?: {
        readonly name?: string | undefined;
        readonly length?: import("effect/Duration").Input | undefined;
        readonly join?: import( "./Mix.js").Join<S, R2> | undefined;
    }): import( "./Script.js").Manner<S, R | R2>;
};
/**
 * A route through named states, the shortest by `Graph.dijkstra`, each edge its own manner.
 * @stability unstable
 */
export declare const route: <S, R>(options: {
    readonly stops: ReadonlyArray<Manners.Stop<S>>;
    readonly edges: ReadonlyArray<{
        readonly from: string;
        readonly to: string;
        readonly cost: number;
        readonly manner: import( "./Script.js").Manner<S, R>;
    }>;
    readonly nearest: (state: S) => string;
}) => import( "./Script.js").Manner<S, R>;
