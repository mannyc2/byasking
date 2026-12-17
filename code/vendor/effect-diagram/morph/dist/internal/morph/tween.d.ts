import * as Scene from "@effect-diagram/scene/Scene";
import type { Match } from "./blend.js";
import { type TransformOptions } from "./matrix.js";
import { type Contrast, type Space } from "./paint.js";
import { type Kind } from "./pair.js";
type Mark = Scene.Mark;
/** A transition's length (ms) when its options give none. */
export declare const DURATION = 200;
/** The cross-fade (ms) a reduced motion cuts with when its options give none. */
export declare const FADE = 150;
/** A transition's options, read once: its length, curve and stagger in ms, and how marks pair and blend. */
export interface Plan extends TransformOptions {
    readonly durationMs: number;
    readonly ease: (p: number) => number;
    readonly staggerMs: number;
    readonly match?: Match | ReadonlyArray<Match> | ((mark: Mark) => string | undefined) | undefined;
    readonly splits?: ReadonlyArray<{
        readonly whole: string;
        readonly pieces: ReadonlyArray<string>;
    }> | undefined;
    readonly space?: Space | undefined;
    readonly resample?: number | undefined;
    readonly contrast?: Contrast | undefined;
}
/** A mark at `f` of its opacity; `f` is held to 0 to 1, so a curve past its end never shows a mark more than drawn. */
export declare const faded: (m: Mark, f: number) => Mark;
/** A transition as this module builds it: its length in ms and the scene at any ms. */
export interface Built {
    readonly durationMs: number;
    readonly sample: (ms: number) => Scene.Scene;
}
/** A transition; with `kind`, a mark pairs only with one of its kind (`Kind`). */
export declare const between: (from: Scene.Scene, to: Scene.Scene, plan: Plan, kind?: Kind) => Built;
/**
 * A transition's reduced form: marks that stay put stay, everything else cross-fades over `fade` ms (or the whole
 * transition when it is shorter), evenly. Its length is the transition's.
 */
export declare const softly: (from: Scene.Scene, to: Scene.Scene, plan: Plan, fade: number) => Built;
export {};
