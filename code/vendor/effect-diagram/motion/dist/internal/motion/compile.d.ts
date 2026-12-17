import * as Scene from "@effect-diagram/scene/Scene";
import { type Spec } from "./clip.js";
import type * as Motion from "./step.js";
import { type Entry, type Source, type Target } from "./step.js";
/** The names a target gives on a scene: ids of marks, parts and groups, as steps name them. */
export declare const namesOf: (target: Target | undefined, scene: Scene.Scene) => ReadonlyArray<string>;
/** A source compiled: each clip placed, its steps handed to the step engine with what compiling found. */
export declare const compile: (source: Source) => Motion.Timeline;
/** The source a timeline was compiled from, or will be once it is read. */
export declare const sourceOf: (tl: Motion.Timeline) => Source;
/** A clip added to a timeline at its place. */
export declare const append: (prev: Motion.Timeline, entry: Entry) => Motion.Timeline;
/** A timeline with options over its own (its viewport, its narration). */
export declare const withOptions: (prev: Motion.Timeline, options: Partial<Motion.TimelineOptions>) => Motion.Timeline;
/** A source with options over its own. */
export declare const sourceWith: (source: Source, options: Partial<Motion.TimelineOptions>) => Source;
/** The clips' ids and windows of a timeline, as compiled; for one built from steps, each top-level step's. */
export declare const clipsOf: (tl: Motion.Timeline) => ReadonlyArray<{
    readonly id: string;
    readonly start: number;
    readonly end: number;
}>;
/** A timeline from its spec, compiled as the clip constructors compile: each clip spec the node it is. */
export declare const fromSpec: (spec: Spec) => Motion.Timeline;
