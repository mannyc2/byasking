import * as Effect from "effect/Effect";
import type { Rows, State } from "./line.js";
import { Page } from "./pageTypes.js";
import { type Actor, type Entry, type Key } from "./scriptTypes.js";
/** What the plan may be told besides the script: the narration's words on their times, and a seed. */
export interface PlanOptions {
    readonly narration?: ReadonlyArray<{
        readonly word: string;
        readonly time: number;
    }> | undefined;
    readonly seed?: string | undefined;
}
/** An entry as a plan takes it: a live fact may be due by a deadline, in ms on the plan's time. */
export interface Planned<F> extends Entry<F> {
    readonly deadline?: number | undefined;
}
/**
 * Where a layer's keys land when some are named like keys of the body's move: each such key on the time its namesake
 * landed, the keys between spread over the time between as their natural lengths share it, and the keys before the
 * first and after the last at their natural lengths. None when no key is named like one of the body's.
 */
export declare const alignLayer: <S, R>(keys: ReadonlyArray<Key<S, R>>, timeOf: (name: string) => number | undefined, earliest: number) => {
    readonly start: number;
    readonly lengths: ReadonlyArray<number>;
} | undefined;
/** The rows a plan fills, empty: the actor holding `first`, idle on it unless it is already moving (`moving`). */
export declare const rows: <S, R>(first: S, moving?: boolean) => Rows<S, R>;
/** Where a plan starts when the actor is already moving: the state drawn then, and its velocity (a live replan). */
export interface Start<S> {
    readonly at: S;
    readonly velocity: S;
}
/** A plan with no facts yet: the page read once, the actor in `first`, standing where `start` says when it moves. */
export declare const begin: <S, F, R>(actor: Actor<S, F, R>, first: S, line: number, start?: Start<S> | undefined) => Effect.Effect<State<S, R>, never, Page>;
/** Plans entries onto a plan, in order: each fact numbered `offset` on from the ones planned before it. */
export declare const foldEntries: <S, F, R>(st: State<S, R>, actor: Actor<S, F, R>, entries: readonly Planned<F>[], offset: number, options: PlanOptions | undefined) => Effect.Effect<State<S, R>, never, R>;
/** A plan's copy, its rows copied: what folding more onto it changes, the plan copied stays as it was. */
export declare const copyOf: <S, R>(st: State<S, R>) => State<S, R>;
/**
 * Entries planned onto a copy of a plan, numbered `offset` on: a live line appends told facts so, and the plan its
 * playing line was made from (held in a `Ref`) is never written.
 */
export declare const appended: <S, F, R>(st: State<S, R>, actor: Actor<S, F, R>, entries: ReadonlyArray<Planned<F>>, offset: number) => Effect.Effect<State<S, R>, never, R>;
/** Folds the script into rows: every fact planned in order against one reading of the page. */
export declare const fold: <S, F, R>(actor: Actor<S, F, R>, entries: ReadonlyArray<Entry<F>>, first: S, line: number, options: PlanOptions | undefined) => Effect.Effect<State<S, R>, never, Page | R>;
/**
 * Fitting a move to its pin, as DESIGN.md §2.6's planner does: slack goes to a hold before the move, a shortfall
 * comes out of the keys up to the pinned one that may shrink, shared as CSS flexbox shares it (by each key's natural
 * length, none below its `min`), and what still can't fit is how late the moment lands.
 */
/** One key's join: its natural and least lengths and the hit-stop after it, in ms. */
export interface Span {
    readonly natural: number;
    readonly min: number;
    readonly freeze: number;
}
/** Where a move starts, each key's fitted length, and how late its pinned moment lands (0 on time). */
export interface Fitted {
    readonly start: number;
    readonly lengths: ReadonlyArray<number>;
    readonly late: number;
}
/** How long a move takes, at its natural lengths, from its start to the moment at key `upTo` (0 for its start). */
export declare const leadIn: (spans: ReadonlyArray<Span>, upTo: number) => number;
/**
 * Fits a move whose free time is `free` so the moment at key `upTo` (−1 for its start) lands on `target`; with no
 * target it starts at `free`.
 */
export declare const fit: (spans: ReadonlyArray<Span>, upTo: number, free: number, target: number | undefined) => Fitted;
