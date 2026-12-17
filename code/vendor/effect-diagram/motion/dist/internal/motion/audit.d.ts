/**
 * A timeline checked as it plays: frames taken at `fps` and at every step's start and end, each checked for text too
 * small to read where the camera leaves it and for text outside the frame's safe area, each problem with the time it
 * shows from and to; and the steps that name a preset, a target or a word nothing has. Pure.
 */
import * as Problem from "@effect-diagram/doc/Problem";
import * as Scene from "@effect-diagram/scene/Scene";
import type * as Motion from "./step.js";
/** What `audit` checks against: how often it looks, the least text size, and the box text keeps to. */
export interface AuditOptions {
    /**
     * Frames a second it looks at, besides every step's start and end (a film's: every line's moments, contacts and the
     * ends of its moves); 10 unless given.
     */
    readonly fps?: number | undefined;
    /** The least text size in px, as drawn; `Scene.lint`'s 11 unless given. */
    readonly minText?: number | undefined;
    /** The box text stays inside; the timeline's frame's safe box (a film's whole frame) unless given. */
    readonly safeArea?: Scene.Box | undefined;
}
/** How often an audit looks, in frames a second: `fps` when it is a rate, else 10. */
export declare const fpsOf: (fps: number | undefined) => number;
/** What a look at a timeline or a film found: where it looked (a time, a frame), and what `Scene.lint` said there. */
export interface Sample<A> {
    readonly at: A;
    readonly problems: ReadonlyArray<Problem.Problem>;
}
/** A problem over the looks in a row that show it: from the first to the last. */
export interface Run<A> {
    readonly first: A;
    readonly last: A;
    readonly problem: Problem.Problem;
}
/**
 * The problems a moving picture can show for a while (text too small, text outside the safe area), each over every
 * run of looks in a row that show it, in the order the runs end.
 */
export declare const runsOf: <A>(samples: ReadonlyArray<Sample<A>>) => ReadonlyArray<Run<A>>;
/**
 * A timeline's problems with the times they show: text the camera shrinks under `minText`, text outside the safe
 * area (text wholly outside the frame is not checked), presets, targets and cue words that name nothing; in order of when they start.
 */
export declare const audit: (timeline: Motion.Timeline, options?: AuditOptions) => ReadonlyArray<Motion.Finding>;
