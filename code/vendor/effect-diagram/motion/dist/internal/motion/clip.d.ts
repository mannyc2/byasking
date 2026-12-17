/**
 * Clips as data (spec 03 §3.5). A clip is a piece of motion with no place yet, held as a `Node`: a step to be placed (a
 * show, a reveal, an animation, a camera...), a group of clips (`All`, `Seq`, `Stagger`), a label, or a clip with a
 * place of its own (`At`: `m.at`, `m.onCue`). The nodes a file or a model can write are the spec's (`ClipSpec`,
 * decoded by `SpecSchema`), and each is a node as it is; the rest carry code (an overlay's function, a curve, a ref, a
 * timeline's steps). The constructors make nodes; `compile.ts` compiles them, with one switch.
 */
import * as Scene from "@effect-diagram/scene/Scene";
import * as Viewport from "@effect-diagram/scene/Viewport";
import type * as Visual from "@effect-diagram/scene/Visual";
import type * as Duration from "effect/Duration";
import * as Schema from "effect/Schema";
import { type Position } from "../../Position.js";
import type * as Motion from "./step.js";
import { type Anchor, type Clip, type Target } from "./step.js";
/** Targets as data: ids of marks, parts or groups. */
export type TargetSpec = string | ReadonlyArray<string>;
/** A keyframe as data. */
export interface KeyframeSpec {
    readonly at?: number | undefined;
    readonly pose?: {
        readonly x?: number | undefined;
        readonly y?: number | undefined;
        readonly rotate?: number | undefined;
        readonly scale?: number | undefined;
    } | undefined;
    readonly opacity?: number | undefined;
    readonly blur?: number | undefined;
    readonly trim?: number | undefined;
}
/** A clip as data: the nodes a spec can hold, each a `Node` as it is. */
export type ClipSpec = {
    readonly _tag: "Show";
    readonly scene: Scene.Scene;
    readonly duration?: number | undefined;
    readonly preserveCamera?: boolean | undefined;
} | {
    readonly _tag: "Hold";
    readonly duration: number;
} | {
    readonly _tag: "Reveal" | "Hide";
    readonly target: TargetSpec;
    readonly duration: number;
    readonly preset?: string | undefined;
    readonly stagger?: number | undefined;
} | {
    readonly _tag: "Animate";
    readonly target: TargetSpec;
    readonly keyframes: ReadonlyArray<KeyframeSpec>;
    readonly duration: number;
    readonly composite?: Motion.Composite | undefined;
    readonly overwrite?: Motion.Overwrite | undefined;
} | {
    readonly _tag: "Emphasis";
    readonly target: TargetSpec;
    readonly preset: Motion.EmphasisName;
    readonly duration: number;
    readonly amount?: number | undefined;
} | {
    readonly _tag: "PassingFlash";
    readonly target: TargetSpec;
    readonly duration: number;
} | {
    readonly _tag: "Circumscribe";
    readonly target: TargetSpec;
    readonly duration: number;
} | {
    readonly _tag: "Spotlight";
    readonly target: TargetSpec;
    readonly duration: number;
} | {
    readonly _tag: "Camera";
    readonly focus?: TargetSpec | undefined;
    readonly zoom?: number | undefined;
    readonly mode?: "van-wijk-nuij" | "log-zoom" | undefined;
    readonly rho?: number | undefined;
    readonly duration: number;
} | {
    readonly _tag: "Label";
    readonly name: string;
} | {
    readonly _tag: "All" | "Seq";
    readonly clips: ReadonlyArray<ClipSpec>;
} | {
    readonly _tag: "Stagger";
    readonly clips: ReadonlyArray<ClipSpec>;
    readonly each: number;
};
/** How targets take turns: ms apart, or a share of the clip's length apart (Manim's `lagRatio`). */
type Lag = {
    readonly lagRatio: number;
};
/**
 * A clip as data, its times in ms (checked again as they are read, so a spec's are checked as a constructor's are).
 * Every `ClipSpec` is a node as it is; a node a spec can't hold carries code: a curve, an overlay's marks, a timeline's
 * steps, a place of its own.
 */
export type Node = {
    readonly _tag: "Show";
    readonly scene: Scene.Scene;
    readonly duration?: number | undefined;
    readonly transition?: Motion.TransitionOptions | undefined;
    readonly preserveCamera?: boolean | undefined;
} | {
    readonly _tag: "Hold";
    readonly duration: number;
} | {
    readonly _tag: "Reveal" | "Hide";
    readonly target: Target;
    readonly duration: number;
    readonly preset?: Motion.Preset | undefined;
    readonly curve?: Motion.Curve | undefined;
    readonly stagger?: number | Lag | undefined;
} | {
    readonly _tag: "Animate";
    readonly target: Target;
    readonly keyframes: ReadonlyArray<Motion.Keyframe>;
    readonly duration: number;
    readonly curve?: Motion.Curve | undefined;
    readonly composite?: Motion.Composite | undefined;
    readonly overwrite?: Motion.Overwrite | undefined;
} | {
    readonly _tag: "Emphasis";
    readonly target: Target;
    readonly preset: Motion.EmphasisName;
    readonly duration: number;
    readonly amount?: number | undefined;
} | {
    readonly _tag: "PassingFlash";
    readonly target: Target;
    readonly duration: number;
    readonly width?: number | undefined;
    readonly color?: string | undefined;
} | {
    readonly _tag: "Circumscribe";
    readonly target: Target;
    readonly duration: number;
    readonly color?: string | undefined;
    readonly padding?: number | undefined;
    readonly shape?: "rect" | "ellipse" | undefined;
} | {
    readonly _tag: "Spotlight";
    readonly target: Target;
    readonly duration: number;
    readonly dimOpacity?: number | undefined;
} | {
    readonly _tag: "Camera";
    readonly duration: number;
    /** Back to the whole scene: the focus and the rest left out. */
    readonly reset?: boolean | undefined;
    readonly focus?: Target | Scene.Box | undefined;
    readonly follow?: Target | undefined;
    readonly zoom?: number | undefined;
    readonly rotate?: number | undefined;
    readonly padding?: number | undefined;
    readonly mode?: "van-wijk-nuij" | "log-zoom" | undefined;
    readonly rho?: number | undefined;
    readonly curve?: Motion.Curve | undefined;
} | {
    readonly _tag: "Along";
    readonly target: Target;
    readonly path: ReadonlyArray<string> | Scene.Outline;
    readonly duration: number;
    readonly from?: number | undefined;
    readonly to?: number | undefined;
} | Overlay | {
    readonly _tag: "Label";
    readonly name: string;
} | {
    readonly _tag: "All" | "Seq";
    readonly clips: ReadonlyArray<Node>;
} | {
    readonly _tag: "Stagger";
    readonly clips: ReadonlyArray<Node>;
    readonly each: number;
    readonly from?: "first" | "last" | "center" | "edges" | "random" | undefined;
    readonly curve?: Motion.Curve | undefined;
    readonly seed?: number | undefined;
} | {
    readonly _tag: "At";
    readonly clip: Node;
    readonly anchor: Anchor;
} | {
    readonly _tag: "Steps";
    readonly steps: ReadonlyArray<Motion.Step>;
    readonly duration: number;
};
/** Marks drawn over the scene: an `overlay`'s, or a signal's (`clipSignal.ts`). */
export interface Overlay {
    readonly _tag: "Overlay";
    /** What made it (`overlay`, `fromSignal`, `visualSignal`): the clip's name. */
    readonly name: string;
    readonly duration: number;
    readonly at: (t: number) => ReadonlyArray<Scene.Mark>;
    readonly reduced?: ((t: number) => ReadonlyArray<Scene.Mark>) | undefined;
    readonly scene?: ((t: number) => Scene.Scene) | undefined;
    /** Whether its frames draw marks only known as they are drawn (asked once a manifest is, when a function). */
    readonly dynamic: boolean | (() => boolean);
    /** A scene its timeline's manifest should read. */
    readonly manifest?: (() => Scene.Scene) | undefined;
}
export type Stagger = Extract<Node, {
    readonly _tag: "Stagger";
}>;
/** A clip's name: what it is, as `Clip.id` says (`reveal`, `passingFlash`, `label:intro`...). */
export declare const nameOf: (node: Node) => string;
/** The delays of a stagger's clips, in ms from its start. */
export declare const delaysOf: (node: Stagger) => ReadonlyArray<number>;
/** A clip's length in ms, alone; its times checked as they are read. */
export declare const lengthOf: (node: Node) => number;
/** A node as a clip: its length worked out, unless the caller knows it. */
export declare const make: (node: Node, durationMs?: number) => Clip;
/** Whether a value is a clip. Total: any value may be asked. */
export declare const isClip: (u: unknown) => u is Clip;
/** A clip's node: what it is, as data (a clip made elsewhere is nothing). */
export declare const nodeOf: (c: Clip) => Node;
/** A scene shown, by `transition` from the scene before; a fresh camera unless `preserveCamera`. */
export declare const show: (scene: Scene.Scene | Visual.PreparedVisual, options?: {
    readonly duration?: Duration.Input | undefined;
    readonly transition?: Motion.TransitionOptions | undefined;
    readonly preserveCamera?: boolean | undefined;
}) => Clip;
/** One scene morphing into another: `from` shown, then `to` by a transition (`options`). */
export declare const morph: (from: Scene.Scene | Visual.PreparedVisual, to: Scene.Scene | Visual.PreparedVisual, options?: Motion.TransitionOptions) => Clip;
/** Nothing for a while. */
export declare const hold: (duration: Duration.Input) => Clip;
/** Targets appear on the scene already drawn, hidden until then, by `preset`; `stagger` by ms or `lagRatio`. */
export declare const reveal: (target: Target, options: {
    readonly duration: Duration.Input;
    readonly preset?: Motion.Preset | undefined;
    readonly curve?: Motion.Curve | undefined;
    readonly stagger?: Duration.Input | Lag | undefined;
}) => Clip;
/** Targets leave by `preset`, and stay gone. */
export declare const hide: (target: Target, options: {
    readonly duration: Duration.Input;
    readonly preset?: Motion.Preset | undefined;
    readonly curve?: Motion.Curve | undefined;
    readonly stagger?: Duration.Input | Lag | undefined;
}) => Clip;
/**
 * Targets moved, faded, blurred or drawn through keyframes; the last holds after. It replaces what earlier clips write
 * to the same channels from its start (`composite: "replace"`, the default) or lays over it (`add`, `accumulate`);
 * `overwrite` says it cuts them, so overlapping is meant (else overlapping `replace` clips are a problem).
 */
export declare const animate: (target: Target, keyframes: ReadonlyArray<Motion.Keyframe>, options: {
    readonly duration: Duration.Input;
    readonly curve?: Motion.Curve | undefined;
    readonly composite?: Motion.Composite | undefined;
    readonly overwrite?: Motion.Overwrite | undefined;
}) => Clip;
/** Targets stressed and back (`amount`, 1 unless given). */
export declare const emphasis: (target: Target, preset: Motion.EmphasisName, options: {
    readonly duration: Duration.Input;
    readonly amount?: number | undefined;
}) => Clip;
/** A flash of light travelling along each target's outline (Manim's `ShowPassingFlash`): `width` a share of it. */
export declare const passingFlash: (target: Target, options: {
    readonly duration: Duration.Input;
    readonly width?: number | undefined;
    readonly color?: string | undefined;
}) => Clip;
/** A frame drawn around the targets and taken away again (Manim's `Circumscribe`). */
export declare const circumscribe: (target: Target, options: {
    readonly duration: Duration.Input;
    readonly color?: string | undefined;
    readonly padding?: number | undefined;
    readonly shape?: "rect" | "ellipse" | undefined;
}) => Clip;
/** The targets lifted and everything else dimmed to `dimOpacity` (0.3), and back. */
export declare const spotlight: (target: Target, options: {
    readonly duration: Duration.Input;
    readonly dimOpacity?: number | undefined;
}) => Clip;
/**
 * A camera onto `focus` (targets, a box, or `"all"` drawn; the whole scene unless given), following `follow`'s
 * targets as they move, at `zoom`, turned `rotate`, flying by `mode` (van Wijk–Nuij with its `rho`, or log-zoom; the
 * boxes mixed when none); `"reset"` back to the whole scene.
 */
export declare const camera: (target: "reset" | {
    readonly focus?: Target | Scene.Box | undefined;
    readonly follow?: Target | undefined;
    readonly zoom?: number | undefined;
    readonly rotate?: number | undefined;
    readonly padding?: number | undefined;
    readonly mode?: "van-wijk-nuij" | "log-zoom" | undefined;
    readonly rho?: number | undefined;
    readonly curve?: Motion.Curve | undefined;
    readonly duration: Duration.Input;
}, resetOptions?: {
    readonly duration: Duration.Input;
    readonly curve?: Motion.Curve | undefined;
}) => Clip;
/** Each target mark moved at even speed through named points or along an outline, `from` to `to` of its length. */
export declare const along: (target: Target, path: ReadonlyArray<string> | Scene.Outline, options: {
    readonly duration: Duration.Input;
    readonly from?: number | undefined;
    readonly to?: number | undefined;
}) => Clip;
/** Marks drawn over the scene by `at` (ms into the clip); `reduced` is their form for less motion. */
export declare const overlay: (options: {
    readonly duration: Duration.Input;
    readonly at: (t: number) => ReadonlyArray<Scene.Mark>;
    readonly reduced?: ((t: number) => ReadonlyArray<Scene.Mark>) | undefined;
}) => Clip;
/** An overlay as a clip: what the signal clips (`clipSignal.ts`) make. */
export declare const overlayClip: (node: Overlay) => Clip;
/** Clips that start together; it ends with the last. */
export declare const all: (clips: ReadonlyArray<Clip>) => Clip;
/** Clips one after another; it ends with the last. */
export declare const seq: (clips: ReadonlyArray<Clip>) => Clip;
/** How `stagger` spaces clips: `each` ms apart, or a share of their length apart (Manim's `lagRatio`). */
export type StaggerOptions = ({
    readonly each: Duration.Input;
    readonly lagRatio?: never;
} | {
    readonly lagRatio: number;
    readonly each?: never;
}) & {
    readonly from?: "first" | "last" | "center" | "edges" | "random" | undefined;
    readonly curve?: Motion.Curve | undefined;
    readonly seed?: number | undefined;
};
/**
 * Clips taking turns: `each` ms apart, or `lagRatio` of their length apart (Manim's `LaggedStart`), from the first,
 * the last, the centre, the edges or shuffled (per `seed`); `curve` spreads the delays. One of `each` and `lagRatio`.
 */
export declare const stagger: (clips: ReadonlyArray<Clip>, options: StaggerOptions) => Clip;
/** A label at a clip's place: a time `atLabel` can name. */
export declare const labelClip: (name: string) => Clip;
/** A clip with a place of its own, which wins over the place it is added at. */
export declare const anchored: (clip: Clip, anchor: Anchor) => Clip;
/** A timeline or a clip as a clip: a timeline's steps as one clip, their times counted from where it is placed. */
export declare const clipOf: (u: Clip | Motion.Timeline) => Clip;
/** A timeline as data: its clips with their places, its viewport and its narration. */
export interface Spec {
    readonly clips: ReadonlyArray<{
        readonly clip: ClipSpec;
        readonly position?: Position | undefined;
    }>;
    readonly viewport?: Viewport.Viewport | undefined;
    readonly narration?: ReadonlyArray<{
        readonly word: string;
        readonly time: number;
    }> | undefined;
}
/** A timeline as data, checked on decode. */
export declare const SpecSchema: Schema.Codec<Spec, unknown>;
/** A clip spec is the node it describes, as it is. */
export declare const specNode: (c: ClipSpec) => Node;
export {};
