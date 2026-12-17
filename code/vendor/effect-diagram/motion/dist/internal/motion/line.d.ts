/**
 * A planned track: holds and joins on their times, found by a binary search and evaluated under a seed made from the
 * line's and the segment's start, so any time gives the same state however it is reached. Nothing steps.
 */
import type * as Problem from "@effect-diagram/doc/Problem";
import type * as Scene from "@effect-diagram/scene/Scene";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Pipeable from "effect/Pipeable";
import type * as Rational from "effect/Rational";
import type { Join, Mixer } from "./mix.js";
import type { Page, Point, Snapshot } from "./pageTypes.js";
import { type Actor, type Contact, type Entry, type Focus, type Line, type Moment, type Placed, type Span } from "./scriptTypes.js";
/** A state held from `start` to `end`; `rest` is when the hold began, for idle, and none in a hit-stop. */
export interface Hold<S> {
    readonly _tag: "Hold";
    readonly start: number;
    readonly end: number;
    readonly state: S;
    readonly rest: number | undefined;
}
/** A join from one key to the next, with the velocity carried into it. */
export interface Joined<S, R> {
    readonly _tag: "Join";
    readonly start: number;
    readonly end: number;
    readonly from: S;
    readonly to: S;
    readonly join: Join<S, R>;
    readonly velocity: S;
}
export type Segment<S, R> = Hold<S> | Joined<S, R>;
/** The index of the segment `t` falls in: the last that starts at or before it (the first before any); -1 if none. */
export declare const findIndex: <S, R>(segments: ReadonlyArray<Segment<S, R>>, t: number) => number;
/** The segment `t` falls in: the last that starts at or before it (the first before any). */
export declare const find: <S, R>(segments: ReadonlyArray<Segment<S, R>>, t: number) => Segment<S, R> | undefined;
/** The seed a segment draws its randomness from: the line's, with the segment's start. */
export declare const seedOf: (line: number, start: number) => number;
/** What moves while a state holds, as an actor gives it. */
export type Idle<S, R> = ((state: S, time: Duration.Duration) => Effect.Effect<S, never, R>) | undefined;
/** A segment's state at `t`. */
export declare const evaluate: <S, R>(segment: Segment<S, R>, t: number, idle: Idle<S, R>, line: number) => Effect.Effect<S, never, R>;
/** A track's state at `t`, or `fallback` on a track with nothing on it. */
export declare const at: <S, R>(segments: ReadonlyArray<Segment<S, R>>, t: number, idle: Idle<S, R>, line: number, fallback: S) => Effect.Effect<S, never, R>;
/**
 * What the planner keeps while it folds a script: the body's track, each layer's, the moments as they are placed, and
 * the Problems. One working record per plan, filled in order and handed to the line when the fold is done.
 */
/** A named moment as placed, before its point and speed are read. */
export interface Raw {
    readonly name: string;
    readonly fact: number;
    readonly id: string | undefined;
    readonly time: number;
    /** Whether it is the moment its fact's time names (or would name, with no time). */
    readonly own: boolean;
    /** Whether a time pinned it. */
    readonly pinned: boolean;
    readonly point: string | undefined;
}
/** The rows a plan fills. */
export interface Rows<S, R> {
    readonly body: Array<Segment<S, R>>;
    readonly layers: Map<Focus<S>, Array<Segment<S, R>>>;
    readonly raws: Array<Raw>;
    /** Each body move as placed: its fact, when it leaves and when it lands. */
    readonly spans: Array<{
        readonly fact: number;
        readonly id: string | undefined;
        readonly start: number;
        readonly end: number;
    }>;
    readonly keys: Array<Placed<S>>;
    readonly problems: Array<Problem.Problem>;
    readonly states: Array<S>;
}
/** The planner's working record. */
export interface State<S, R> {
    /** The actor's name, for Problems. */
    readonly name: string;
    /** What moves while a state holds. */
    readonly idle: Idle<S, R>;
    /** How the actor rides its ground while a state holds, at a time of the line in ms; none when nothing moves it. */
    readonly ride: ((state: S, time: number) => Effect.Effect<S, never, R>) | undefined;
    readonly rows: Rows<S, R>;
    readonly mixer: Mixer<S>;
    /** Whether two states are the same, by the actor's Schema. */
    readonly same: (a: S, b: S) => boolean;
    /** The actor's own blend: the Schema's mix. */
    readonly join: Join<S, R>;
    readonly rate: Rational.Rational;
    /** One frame's length, in ms. */
    readonly frame: number;
    /** The line's seed. */
    readonly line: number;
    /** The least hold before a fact with no time, in ms. */
    readonly hold: number;
    /** Gives a seam the one reading of the page the plan took. */
    readonly seam: <A, E, R2>(self: Effect.Effect<A, E, R2>) => Effect.Effect<A, E, Exclude<R2, Page>>;
    readonly snapshot: Snapshot;
    /** The state after the facts so far. */
    state: S;
    /** The body's state where it stands free. */
    at: S;
    /** The body's velocity there, a second. */
    velocity: S;
    /** When the body stands free. */
    free: number;
    /** When the last fact's change ended, layers included. */
    lastEnd: number;
    /** The last time a fact pinned. */
    lastPin: number;
}
/**
 * A planned line: the state at any time by replay of the plan (the body's track, each layer's over it, then idle and
 * the ride on a hold), and its moments and contacts, each on the first frame at or after it, with the point the key names and how
 * fast that point arrived.
 */
declare class LineImpl<S, R> extends Pipeable.Class implements Line<S, R> {
    readonly name: string;
    readonly rate: Rational.Rational;
    readonly duration: Duration.Duration;
    readonly at: (time: Duration.Input) => Effect.Effect<S, never, R>;
    readonly draw: (state: S) => Effect.Effect<Scene.Scene, never, R>;
    readonly scene: (time: Duration.Input) => Effect.Effect<Scene.Scene, never, R>;
    readonly point: (time: Duration.Input, name: string) => Effect.Effect<Option.Option<Point>, never, R>;
    readonly moments: ReadonlyArray<Moment>;
    readonly contacts: ReadonlyArray<Contact>;
    readonly spans: ReadonlyArray<Span>;
    readonly problems: ReadonlyArray<Problem.Problem>;
    readonly states: ReadonlyArray<S>;
    readonly keys: ReadonlyArray<Placed<S>>;
    constructor(fields: Omit<Line<S, R>, "pipe">);
}
/** A line from its fields: one made by another (a camera's, its shake laid over) as a plan's are. */
export declare const of: <S, R>(fields: Omit<Line<S, R>, "pipe">) => Line<S, R>;
/** The state a plan's rows give at `t`: the body, each layer's part over it, then idle and the ride on a hold. */
export declare const seek: <S, R>(st: State<S, R>, first: S) => (t: number) => Effect.Effect<S, never, R>;
/** Builds the line from a finished fold. */
export declare const make: <S, F, R>(st: State<S, R>, actor: Actor<S, F, R>, entries: readonly Entry<F>[], first: S) => Effect.Effect<LineImpl<S, R>, never, R>;
export {};
