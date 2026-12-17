/**
 * Timelines: steps placed on one time line (shows, reveals and hides, animations and emphasis, overlays, camera
 * moves, marks sent along a path, holds, and parallels and sequences of them), each after the one before it, with
 * it, at a time or on a narrated word; and the reduced form of every motion. A timeline is a pure function of time,
 * as a transition is.
 */
import type * as Problem from "@effect-diagram/doc/Problem";
import * as Scene from "@effect-diagram/scene/Scene";
import type * as Motion from "./step.js";
import { type Leaf, type Source, type Spot, type Window } from "./step.js";
type Box = Scene.Box;
type Fade = {
    readonly fade?: number | undefined;
};
/** What a live timeline does to the first transition after an interrupt (carry the marks' velocity). */
export type WrapFirst = (tr: Motion.Transition) => Motion.Transition;
declare const INSIDE: unique symbol;
/**
 * What a timeline built from clips adds to its steps: its labels, what building found, each clip's id and window, and
 * what its manifest can't see in its steps (a signal's scenes, whether one changes as it plays).
 */
export interface Meta {
    readonly labels?: ReadonlyMap<string, number> | undefined;
    readonly problems?: ReadonlyArray<Problem.Problem> | undefined;
    readonly clips?: ReadonlyArray<{
        readonly id: string;
        readonly start: number;
        readonly end: number;
    }> | undefined;
    /** Whether its frames draw what its steps can't say (asked once its manifest is, when a function). */
    readonly dynamic?: boolean | (() => boolean) | undefined;
    readonly scenes?: ReadonlyArray<() => Scene.Scene> | undefined;
    /** What it was compiled from, for `add` to go on from. */
    readonly source?: Source;
}
/** What a timeline keeps for its reduced form and `Motion.audit`: what it was built with and where each step sits. */
export interface Inside {
    readonly options: Motion.TimelineOptions;
    readonly meta: Meta;
    readonly fade?: number | undefined;
    readonly spots: ReadonlyArray<Spot>;
    /** The scene showing when a time comes, settled, and where its own box lands in the frame. */
    readonly settled: (time: number) => {
        readonly scene: Scene.Scene;
        readonly home: Box;
    };
}
/** A timeline with each step's window, a seek that can leave the overlays out, and what it was built from. */
export interface Placed extends Motion.Timeline {
    readonly windows: ReadonlyArray<Window>;
    readonly seek: (time: number, overlays?: boolean) => Scene.Scene;
    readonly [INSIDE]: Inside;
}
/** Whether a value is a timeline: it carries the brand. Total: any value may be asked. */
export declare const isTimeline: (u: unknown) => u is Motion.Timeline;
/** How long a leaf lasts from its start: a staggered one until its last target is done. */
export declare const lengthOf: (step: Exclude<Leaf, {
    readonly _tag: "Show";
}>) => number;
/** A placed timeline: one built here as it is, any other placed again from its steps. */
export declare const placedOf: (m: Motion.Timeline) => Placed;
/** What a placed timeline keeps; for any other, what placing its steps again gives. */
export declare const insideOf: (m: Motion.Timeline) => Inside;
export declare const timeline: (steps: ReadonlyArray<Motion.Step>, options?: Motion.TimelineOptions, fade?: number, wrapFirst?: WrapFirst, meta?: Meta) => Placed;
/**
 * A timeline placed when one of its fields is first read (`build`, once), with `own` fields of its own from the start:
 * what building on a timeline makes, so a chain of changes is compiled once, at its end.
 */
export declare const lazily: (build: () => Placed, own: object) => Placed;
export declare function reduced(motion: Motion.Transition, options?: Fade): Motion.Transition;
export declare function reduced(motion: Motion.Timeline, options?: Fade): Motion.Timeline;
export {};
