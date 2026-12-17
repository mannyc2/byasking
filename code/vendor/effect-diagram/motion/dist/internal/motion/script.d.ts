import type * as Problem from "@effect-diagram/doc/Problem";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as Metric from "effect/Metric";
import * as Result from "effect/Result";
import * as Schema from "effect/Schema";
import type { Point } from "./pageTypes.js";
import { type PlanOptions } from "./plan.js";
import type { Actor, Entry, Line, Script } from "./scriptTypes.js";
/** A script of these entries, in order: its facts are any of theirs. */
export declare const make: <E extends Entry<unknown>>(entries: Iterable<E>) => Script<E["fact"]>;
/** A fact on a time: a number is milliseconds. */
export declare const at: <F>(time: Duration.Input, fact: F) => Entry<F>;
/** A fact after the one before it, once that change is done and its state has held for the actor's least hold. */
export declare const after: <F>(fact: F) => Entry<F>;
/** A fact on a word of the narration: the time the narration says the word. */
export declare const onWord: <F>(word: string, fact: F) => Entry<F>;
/** One entry as JSON: `at` in ms, or `word`, or neither. */
export declare const entrySchema: <F>(facts: Schema.Codec<F, unknown>) => Schema.Struct<{
    readonly at: Schema.optionalKey<Schema.DurationFromMillis>;
    readonly word: Schema.optionalKey<Schema.String>;
    readonly fact: Schema.Codec<F, unknown, never, never>;
}>;
/** A script as JSON: its entries. */
export declare const schema: <F>(facts: Schema.Codec<F, unknown>) => Schema.Struct<{
    readonly entries: Schema.$Array<Schema.Struct<{
        readonly at: Schema.optionalKey<Schema.DurationFromMillis>;
        readonly word: Schema.optionalKey<Schema.String>;
        readonly fact: Schema.Codec<F, unknown, never, never>;
    }>>;
}>;
/** A script read from JSON against the facts an actor understands, or every Problem in it, each at its path. */
export declare const decode: <F>(facts: Schema.Codec<F, unknown>) => (json: unknown) => Result.Result<Script<F>, ReadonlyArray<Problem.Problem>>;
/** How many Problems plans have found, by code. */
export declare const problemCount: Metric.Frequency;
/** How long plans take. */
export declare const planTime: Metric.Histogram<Duration.Duration>;
/**
 * Plans a script for an actor from its first state, against one reading of the page, at the frame rate provided:
 * every moment a fact pins on its frame, every mistake a Problem.
 */
export declare const plan: <S, F, R>(script: Script<NoInfer<F>>, actor: Actor<S, F, R>, first: S, options?: PlanOptions | undefined) => Effect.Effect<Line<S, R>, never, import( "./pageTypes.js").Page | R>;
/** Where a ground's state puts it: given for any line, and for a scroll's number line optional. */
type Where<G> = [G] extends [number] ? [where?: (state: G) => Point] : [where: (state: G) => Point];
/**
 * An actor standing on another's line, which moves under it: a scroll's page (a number line, the page moved up by
 * it), or any line whose state `where` places. Its `ride` is given the ground while a state holds; its moves are the
 * page's, drawn where the page is.
 */
export declare const riding: {
    <G, R2>(ground: Line<G, R2>, ...where: Where<G>): <S, F, R>(actor: Actor<S, F, R>) => Actor<S, F, R | R2>;
    <S, F, R, G, R2>(actor: Actor<S, F, R>, ground: Line<G, R2>, ...where: Where<G>): Actor<S, F, R | R2>;
};
/** Every code a plan's Problems carry, with its severity and what it means. */
export declare const codes: ReadonlyArray<Problem.TypeCodeInfo>;
export {};
