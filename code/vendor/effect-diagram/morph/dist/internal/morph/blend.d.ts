/**
 * The N-way blend over the union of keyed marks. Every mark of any state is drawn: its opacity is the sum of the
 * weights of the states that have it (times its own opacity there), so a mark one state lacks fades instead of popping
 * at a crossover; its geometry is the weighted mean across the states that have it, directly (never a scale that
 * distorts corners and strokes); shapes of different kinds or counts are brought to one outline first; transforms
 * blend in polar form; written colours blend in premultiplied OKLab. A text whose words or face differ across the
 * states is drawn once for each, laid in the box they mix to, each at its own presence, its copies under names no
 * mark has; blended again, a copy is a text of its own, fading where it was drawn (`text.ts`). A group is drawn once,
 * its transform and opacity mixed across the states that draw it (`groupsOf`). Plain.
 */
import * as Scene from "@effect-diagram/scene/Scene";
import { type TransformOptions } from "./matrix.js";
import { type Contrast, type Paints, type Space } from "./paint.js";
type Mark = Scene.Mark;
/** What a mark is matched by across states. */
export type Match = "id" | "part" | "key" | "row" | "near";
/** The options the blend reads. */
export interface BlendOptions extends TransformOptions {
    readonly space?: Space | undefined;
    readonly match?: Match | ReadonlyArray<Match> | ((mark: Mark) => string | undefined) | undefined;
    readonly resample?: number | undefined;
    readonly contrast?: Contrast | undefined;
    readonly pinnedPoses?: ReadonlyMap<string, Scene.Pose> | undefined;
}
/** A mark's key: the first way of matching that gives one, else its id. */
export declare const keyOf: (match: BlendOptions["match"]) => (m: Mark) => string;
/**
 * The blended marks of the states, in the union's drawing order, written into `out`; the paints they read through
 * `paints`, which keeps the swatches of tokens mixed.
 */
export declare const blendMarks: (out: Array<Mark>, states: ReadonlyArray<Scene.Scene>, weights: ReadonlyArray<number>, options: BlendOptions, paints: Paints) => void;
/**
 * The scene fields of the blend: the heaviest state's, its size, camera and groups blended, palettes merged, with a
 * swatch for each mix of tokens its marks are painted with.
 */
export declare const blendScene: (states: ReadonlyArray<Scene.Scene>, weights: ReadonlyArray<number>, options: BlendOptions, into?: Array<Mark>) => Scene.Scene | undefined;
export {};
