/**
 * The library's laws for any actor, and its own, over states, facts and rooms drawn from its Schemas, each an
 * `Arbitrary.checkEffect`: a failure comes back shrunk, with its replay. Nothing here runs an Effect.
 */
import * as Arbitrary from "effect/Arbitrary";
import * as Effect from "effect/Effect";
import type { Page } from "./pageTypes.js";
import type { Actor } from "./scriptTypes.js";
/** The library's laws: `mix` (a blend is a state, exact at both ends), `move` (a manner's move ends where it goes,
 * its keys are states, its lengths sane), `seek` (a line gives the same state however it is sought), `frames` (a
 * pinned moment is on its frame's time exactly) and `keys` (with no idle and no ride, the line at a key's time is the
 * key). */
export type Law = "mix" | "move" | "seek" | "frames" | "keys";
/** One law's result: whether it held, how often it was checked, and the shrunk counterexample if it didn't. */
export interface Outcome {
    readonly law: string;
    readonly ok: boolean;
    readonly checked: number;
    readonly counterexample?: unknown;
    readonly message?: string | undefined;
}
/**
 * What the laws draw from and how long they run.
 * @stability unstable
 */
export interface LawsOptions<S, F, R> {
    readonly runs?: number | undefined;
    readonly seed?: string | number | undefined;
    /** The states drawn: the actor's Schema's unless given. */
    readonly states?: Arbitrary.Arbitrary<S> | undefined;
    /** The facts drawn: the actor's Schema's unless given. */
    readonly facts?: Arbitrary.Arbitrary<F> | undefined;
    /** The actor's own laws, over two states. */
    readonly own?: Readonly<Record<string, (from: S, to: S) => Effect.Effect<boolean, never, Page | R>>> | undefined;
}
/** The library's laws and the actor's own, for an actor on the page in context. */
export declare const laws: <S, F, R>(actor: Actor<S, F, R>, options?: LawsOptions<S, F, R>) => Effect.Effect<Outcome[], never, Page | R>;
