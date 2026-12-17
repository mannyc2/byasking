/**
 * What a target looks like at a moment of a step, relative to how it is drawn: entering or leaving by a preset,
 * through an animation's keyframes, or stressed by an emphasis; and when each of a step's targets takes its turn.
 * The built-in presets are data, as a user's are. Pure.
 */
import type * as Look from "@effect-diagram/scene/Look";
import type * as Scene from "@effect-diagram/scene/Scene";
import * as Context from "effect/Context";
import type * as Motion from "./step.js";
/** A target as it is at a moment, against how it is drawn: posed, at a share of its opacity, blurred, cut, drawn. */
export interface State {
    readonly pose: Scene.Pose | undefined;
    readonly opacity: number;
    readonly blur: number;
    readonly wipe: {
        readonly direction: Look.Direction;
        readonly share: number;
    } | undefined;
    /** The share of its open lines drawn, when the moment draws them. */
    readonly trim: number | undefined;
}
/** A preset made ready to play: its curve built once, and whether it moves anything (else it only fades or draws). */
export interface Entrance {
    readonly from: Scene.Pose | undefined;
    readonly opacity: number;
    readonly blur: number;
    readonly wipe: Look.Direction | undefined;
    readonly draw: boolean;
    readonly fade: number;
    readonly ease: (x: number) => number;
    readonly kinetic: boolean;
}
/** The presets every timeline knows. */
export declare const BUILTIN: Readonly<Record<Look.PresetName, Look.PosePreset>>;
/** The preset a name gives: the timeline's own first, then the built-in ones; none for a name neither knows. */
export declare const presetOf: (name: string, own: Readonly<Record<string, Look.PosePreset>> | undefined) => Look.PosePreset | undefined;
/** A preset ready to play for the `index`th target of a step `duration` ms long, along `easing` when the step gives one. */
export declare const entrance: (p: Look.PosePreset, duration: number, index: number, easing: Motion.Curve | undefined) => Entrance;
/** The opacity a preset gives at `x` of its time: from its start opacity to as drawn over its `fade` share. */
export declare const alphaOf: (e: Entrance, x: number) => number;
/** A target `x` of the way through entering (0 hidden, 1 as drawn); a hide reads it from 1 down to 0. */
export declare const entering: (e: Entrance, x: number) => State;
/**
 * An animation's keyframes made ready: from how the target is drawn (unless the first is at 0) through each, at its
 * share of the step or spread evenly; the last holds after.
 */
export declare const keyframes: (frames: ReadonlyArray<Motion.Keyframe>, duration: number, easing: Motion.Curve | undefined) => (x: number) => State;
/** How much a highlight dims what it doesn't name, at amount 1 (a spotlight's amount is worked from it). */
export declare const HIGHLIGHT_DIM = 0.7;
/**
 * An emphasis at `x` of a step `duration` ms long, `amount` times its usual size: the pose of its targets and how far
 * every other mark dims (a highlight's).
 */
export declare const emphasis: (name: Motion.EmphasisName, duration: number, amount: number) => (x: number) => {
    readonly pose: Scene.Pose;
    readonly dim: number;
};
/** When each of `n` targets starts after its step does, in ms. */
export declare const delays: (n: number, stagger: Motion.Stagger | undefined) => ReadonlyArray<number>;
/** The presets a host offers by name (`Motion.Presets`): read by a player and by timelines built with them. */
/** Presets a host offers by name: what `Motion.register` adds, for players and the timelines built with them. */
export interface Registry {
    readonly presets: Readonly<Record<string, Look.PosePreset>>;
}
declare const Presets_base: Context.Reference<Registry>;
/** Empty by default: the built-in presets need no registry. */
export declare class Presets extends /*#__PURE__*/ Presets_base {
}
export {};
