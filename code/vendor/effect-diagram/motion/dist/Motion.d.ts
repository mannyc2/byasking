import type * as Look from "@effect-diagram/scene/Look";
import * as Scene from "@effect-diagram/scene/Scene";
import * as Units from "@effect-diagram/scene/Units";
import * as Visual from "@effect-diagram/scene/Visual";
import type * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import type * as Scope from "effect/Scope";
import * as Stream from "effect/Stream";
import * as Audits from "./internal/motion/audit.js";
import * as Clips from "./internal/motion/clip.js";
import type { Film } from "./internal/motion/filmTypes.js";
import { Presets } from "./internal/motion/presets.js";
import * as Signals from "./internal/motion/signal.js";
import { type Clip, type Composite, type Finding, type Overwrite, type Preset, type Step, type Timeline, type TimelineOptions, type Transition } from "./internal/motion/step.js";
import * as Players from "./Player.js";
import type * as Position from "./Position.js";
export type { AuditOptions } from "./internal/motion/audit.js";
export type { StaggerOptions } from "./internal/motion/clip.js";
export type { ClipSpec, KeyframeSpec, Spec, TargetSpec } from "./internal/motion/clip.js";
export type { Registry } from "./internal/motion/presets.js";
export type { Anchor, Clip, Target } from "./internal/motion/step.js";
export { ClipTypeId } from "./internal/motion/step.js";
export type { Composite, Curve, EmphasisName, Finding, Keyframe, Overwrite, Preset, Stagger, Start, Step, Timeline, TimelineOptions } from "./internal/motion/step.js";
export { TimelineTypeId } from "./internal/motion/step.js";
export type { PlaybackState, Player, PlayerEvent } from "./Player.js";
/** A preset as data (`Look.PosePreset`): where a target enters from, its opacity, blur, wipe and curve. */
export type PosePreset = Look.PosePreset;
/** The built-in presets' names (`Look.PresetName`). */
export type PresetName = Look.PresetName;
export declare const builtinPresets: Readonly<Record<PresetName, PosePreset>>;
/** Presets a host offers by name: what `register` adds, for players and the timelines built with them. */
export { Presets };
/**
 * Offers presets by name to everything inside, merged over the outer `Presets`: an inner preset wins over an outer
 * one of the same name, and both over a built-in one. A plain timeline takes them as its `presets`
 * (`Motion.timeline(steps, { presets: (yield* Motion.Presets).presets })`); a `player` reads them itself.
 */
export declare const register: (presets: Readonly<Record<string, PosePreset>>) => Layer.Layer<never>;
/**
 * Steps on one time line, each after the one before it unless its `start` says otherwise. A camera frames the marks,
 * parts or groups it names (none: the whole scene) and keeps its frame until the next; a mark sent along a path stays
 * where it arrived; a target a reveal names is hidden until then, and one a hide names stays gone. With a `viewport`,
 * every scene is the viewport's size, a scene of another size takes it by the viewport's fit, and a camera frames into
 * the viewport's safe box.
 */
export declare const timeline: (steps: ReadonlyArray<Step>, options?: TimelineOptions) => Timeline;
/** Steps that start together, each with the parallel unless its `start` says otherwise; it ends with the last. */
export declare const parallel: (...steps: ReadonlyArray<Step>) => Step;
/** Steps one after another from when the sequence starts; it ends with the last. */
export declare const sequence: (...steps: ReadonlyArray<Step>) => Step;
/**
 * A timeline's problems with the times they show (`Finding`): text a camera shrinks under `minText` (11 px unless
 * given) or pushes outside the safe area (the timeline's frame's safe box unless given), from frames taken at `fps`
 * (10 unless given) and at every step's start and end; and presets, targets and cue words that name nothing. Text
 * wholly outside the frame (a camera crops it away) is not checked, as a film's is not. Plain.
 *
 * A film's (an Effect, as its frames are): the same checks on its frames, taken at `fps` and on every line's moments,
 * contacts and the ends of its moves, of the text a viewer sees (some of it in the frame), the safe area the whole
 * frame unless given; each problem at its line (`/cast/<i>`) and saying the frames it shows on. Unstable as `Film` is,
 * since it takes one; a timeline's audit is as it was.
 * @stability unstable
 */
export declare const audit: {
    (options?: Audits.AuditOptions): <A extends Timeline | Film<unknown>>(self: A) => A extends Film<infer R> ? Effect.Effect<ReadonlyArray<Finding>, never, R> : ReadonlyArray<Finding>;
    (timeline: Timeline, options?: Audits.AuditOptions): ReadonlyArray<Finding>;
    <R>(film: Film<R>, options?: Audits.AuditOptions): Effect.Effect<ReadonlyArray<Finding>, never, R>;
};
/**
 * Reveals a drawn scene part by part in reading order (or `order`): the scene is one layout of the whole, so nothing
 * jumps. Each part takes `step` ms (default 400), lines growing from their start, or enters by `preset`. Plain.
 */
export declare const build: {
    (options?: BuildOptions): (self: Scene.Scene | Visual.PreparedVisual) => Timeline;
    (self: Scene.Scene | Visual.PreparedVisual, options?: BuildOptions): Timeline;
};
/** How `build` reveals a scene. */
export interface BuildOptions {
    /** The parts in the order they appear; reading order unless given. */
    readonly order?: ReadonlyArray<string> | undefined;
    /** Each part's time (a number is ms; 400 ms unless given). */
    readonly step?: Duration.Input | undefined;
    /** How each part enters; a plain reveal, lines growing from their start, unless given. */
    readonly preset?: Preset | undefined;
}
/**
 * Plays a timeline from any clock (R-CHAR-22). A timeline takes a time value only, so any stream of times in ms
 * drives it: `frames` below for real time and video, the presenter's scroll driver (progress times `duration`),
 * or the times a test chooses. Each time is a seek.
 *
 * A film plays the same way (DESIGN-3 §16): each time a seek of every line, drawn as `Film.frame` draws it, with the
 * film's requirements. Unstable as `Film` is, since it takes one; a timeline plays as it did.
 * @stability unstable
 */
export declare const play: {
    <E, R>(times: Stream.Stream<number, E, R>): <A extends Timeline | Film<unknown>>(self: A) => Stream.Stream<Scene.Scene, E, R | (A extends Film<infer R2> ? R2 : never)>;
    <E, R>(timeline: Timeline, times: Stream.Stream<number, E, R>): Stream.Stream<Scene.Scene, E, R>;
    <R2, E, R>(film: Film<R2>, times: Stream.Stream<number, E, R>): Stream.Stream<Scene.Scene, E, R | R2>;
};
/**
 * Frames of a timeline at `fps` (R-CHAR-22): paced by Effect's `Clock`, which is real time on a page and a
 * `TestClock` in a test, or with `paced: false` every frame as fast as it is pulled: a video's frames at a fixed
 * rate.
 *
 * A film's frames are its own (DESIGN-3 §16): at its rate unless `fps` is given, frame `i` at `i / rate` up to the one
 * showing its end, as `Film.length` counts them and `Film.record` takes them; each a seek of every line, paced or
 * pulled the same way. Unstable as `Film` is, since it takes one; a timeline's frames are as they were.
 * @stability unstable
 */
export declare const frames: {
    (options?: FramesOptions): <A extends Timeline | Film<unknown>>(self: A) => Stream.Stream<Scene.Scene, never, A extends Film<infer R> ? R : never>;
    (timeline: Timeline | Transition, options?: FramesOptions): Stream.Stream<Scene.Scene>;
    <R>(film: Film<R>, options?: FramesOptions): Stream.Stream<Scene.Scene, never, R>;
};
/** How `frames` plays a timeline or a film. */
export interface FramesOptions {
    /** Frames a second (exact as `[30000, 1001]`): 60 for a timeline, a film's own rate for a film. */
    readonly fps?: Units.Fps | undefined;
    /** Whether each frame waits for its time on the `Clock` (the default), or comes as fast as it is pulled. */
    readonly paced?: boolean | undefined;
}
/**
 * The same motion for readers who ask for less (R-CHAR-36): end states unchanged; movement, large scaling and
 * camera moves become cuts or cross-fades of `fade` (a `Duration.Input`; a number is ms; default 150 ms); opacity and
 * colour changes stay; overlays play their `reduced` form. Apply it when the platform asks (the presenter reads the preference), or force it
 * either way. A page that reduces only transitions takes `Transition.reduced` (`@effect-diagram/morph`).
 */
export declare const reduced: {
    (options?: {
        readonly fade?: Duration.Input | undefined;
    }): <A extends Transition | Timeline>(self: A) => A extends Timeline ? Timeline : Transition;
    (transition: Transition, options?: {
        readonly fade?: Duration.Input | undefined;
    }): Transition;
    (timeline: Timeline, options?: {
        readonly fade?: Duration.Input | undefined;
    }): Timeline;
};
/** Whether a value is a timeline: it carries the timeline brand. Total: any value may be asked. */
export declare const isTimeline: (u: unknown) => u is Timeline;
/** The brand every player carries (`Player.TypeId`). */
export declare const PlayerTypeId: Players.TypeId;
/** Whether a value is a clip. Total: any value may be asked. */
export declare const isClip: (u: unknown) => u is Clip;
/**
 * A timeline as data, checked on decode: its clips by kind with their places, its viewport and narration (for a model
 * to write, a file to keep, a test to round-trip). `fromSpec` compiles one.
 */
export declare const SpecSchema: import("effect/Schema").Codec<Clips.Spec, unknown, never, never>;
/** A timeline from its spec (`SpecSchema`), compiled as the clip constructors compile. */
export declare const fromSpec: (spec: Clips.Spec) => Timeline;
/** The timeline with nothing on it: what clips are added to. */
export declare const empty: Timeline;
/** A scene (or a prepared visual's) shown, by `transition` from the scene before; a fresh camera unless `preserveCamera`. */
export declare const show: (scene: Scene.Scene | Visual.PreparedVisual, options?: {
    readonly duration?: Duration.Input | undefined;
    readonly transition?: import( "./internal/motion/step.js").TransitionOptions | undefined;
    readonly preserveCamera?: boolean | undefined;
}) => Clip;
/** One scene morphing into another: `from` shown, then `to` by a transition. */
export declare const morph: (from: Scene.Scene | Visual.PreparedVisual, to: Scene.Scene | Visual.PreparedVisual, options?: import( "./internal/motion/step.js").TransitionOptions) => Clip;
/** Nothing for a while. */
export declare const hold: (duration: Duration.Input) => Clip;
/** Targets appear on the scene already drawn, hidden until then, by `preset`; `stagger` by ms or `lagRatio`. */
export declare const reveal: (target: import( "./Motion.js").Target, options: {
    readonly duration: Duration.Input;
    readonly preset?: Preset | undefined;
    readonly curve?: import( "./Motion.js").Curve | undefined;
    readonly stagger?: Duration.Input | {
        readonly lagRatio: number;
    } | undefined;
}) => Clip;
/** Targets leave by `preset`, and stay gone. */
export declare const hide: (target: import( "./Motion.js").Target, options: {
    readonly duration: Duration.Input;
    readonly preset?: Preset | undefined;
    readonly curve?: import( "./Motion.js").Curve | undefined;
    readonly stagger?: Duration.Input | {
        readonly lagRatio: number;
    } | undefined;
}) => Clip;
/**
 * Targets moved, faded, blurred or drawn through keyframes; the last holds after. It replaces what earlier clips write
 * to the same channels from its start (`composite: "replace"`, the default) or lays over it (`add`, `accumulate`);
 * `overwrite` says it cuts them, so overlapping is meant (else overlapping `replace` clips are a problem).
 */
export declare const animate: (target: import( "./Motion.js").Target, keyframes: ReadonlyArray<import( "./Motion.js").Keyframe>, options: {
    readonly duration: Duration.Input;
    readonly curve?: import( "./Motion.js").Curve | undefined;
    readonly composite?: Composite | undefined;
    readonly overwrite?: Overwrite | undefined;
}) => Clip;
/** Targets stressed and back. */
export declare const emphasis: (target: import( "./Motion.js").Target, preset: import( "./Motion.js").EmphasisName, options: {
    readonly duration: Duration.Input;
    readonly amount?: number | undefined;
}) => Clip;
/** A flash travelling along each target's outline (Manim's `ShowPassingFlash`). */
export declare const passingFlash: (target: import( "./Motion.js").Target, options: {
    readonly duration: Duration.Input;
    readonly width?: number | undefined;
    readonly color?: string | undefined;
}) => Clip;
/** A frame drawn around the targets and taken away again (Manim's `Circumscribe`). */
export declare const circumscribe: (target: import( "./Motion.js").Target, options: {
    readonly duration: Duration.Input;
    readonly color?: string | undefined;
    readonly padding?: number | undefined;
    readonly shape?: "rect" | "ellipse" | undefined;
}) => Clip;
/** The targets lifted and the rest dimmed to `dimOpacity`, and back. */
export declare const spotlight: (target: import( "./Motion.js").Target, options: {
    readonly duration: Duration.Input;
    readonly dimOpacity?: number | undefined;
}) => Clip;
/**
 * A camera onto `focus` (following `follow`'s targets as they move), or `"reset"` to the whole scene. With a `mode` it
 * flies along `Camera.interpolate`'s path: van Wijk–Nuij's (zooming out to pan; `rho`, 1.42, says how far) or
 * log-zoom's; with none it mixes the boxes.
 */
export declare const camera: (target: "reset" | {
    readonly focus?: import( "./Motion.js").Target | Scene.Box | undefined;
    readonly follow?: import( "./Motion.js").Target | undefined;
    readonly zoom?: number | undefined;
    readonly rotate?: number | undefined;
    readonly padding?: number | undefined;
    readonly mode?: "van-wijk-nuij" | "log-zoom" | undefined;
    readonly rho?: number | undefined;
    readonly curve?: import( "./Motion.js").Curve | undefined;
    readonly duration: Duration.Input;
}, resetOptions?: {
    readonly duration: Duration.Input;
    readonly curve?: import( "./Motion.js").Curve | undefined;
}) => Clip;
/** Each target mark moved at even speed through named points or along an outline. */
export declare const along: (target: import( "./Motion.js").Target, path: ReadonlyArray<string> | Scene.Outline, options: {
    readonly duration: Duration.Input;
    readonly from?: number | undefined;
    readonly to?: number | undefined;
}) => Clip;
/** Marks drawn over the scene, ms into the clip; `reduced` their form for less motion. */
export declare const overlay: (options: {
    readonly duration: Duration.Input;
    readonly at: (t: number) => ReadonlyArray<Scene.Mark>;
    readonly reduced
    /** The brand every player carries (`Player.TypeId`). */
    ?: ((t: number) => ReadonlyArray<Scene.Mark>) | undefined;
}) => Clip;
/** A signal of scenes drawn over what shows, for its length. */
export declare const fromSignal: (signal: Signals.Signal<Scene.Scene>) => Clip;
/**
 * A visual drawn from a signal's value, its groups, palette and defs with its marks. Paint-only (`props: "paint-only"`,
 * or `auto` finding no frame at 60 a second changes more than colour and opacity) lays the visual out once per timeline
 * and repaints it each frame, its timeline's manifest still static; otherwise it is laid out each frame. A frame that
 * changes more than paint is laid out whatever the props say. A visual that does not lay out throws its `LayoutError`.
 */
export declare const visualSignal: <A>(signal: Signals.Signal<A>, render: (value: A) => Visual.Visual<"sync">, options?: {
    readonly props?: "auto" | "paint-only" | "local-geometry" | "layout" | undefined;
    readonly measure?: import("@effect-diagram/text/Text").Measure | undefined;
}) => Clip;
/** Clips that start together; it ends with the last. */
export declare const all: (clips: ReadonlyArray<Clip>) => Clip;
/** Clips one after another; it ends with the last. */
export declare const seq: (clips: ReadonlyArray<Clip>) => Clip;
/**
 * Clips taking turns: `each` ms apart, or `lagRatio` of their length apart (Manim's `LaggedStart`), from the first,
 * the last, the centre, the edges or shuffled (per `seed`); `curve` spreads the delays. One of `each` and `lagRatio`.
 */
export declare const stagger: (clips: ReadonlyArray<Clip>, options: Clips.StaggerOptions) => Clip;
/** How a clip added to a timeline meets earlier ones' animations, over what it says itself. */
interface AddOptions {
    readonly composite?: Composite | undefined;
    readonly overwrite?: Overwrite | undefined;
}
/**
 * A clip added to a timeline at `position` (after the clip added before it unless given); `composite` and `overwrite`
 * override how its animations meet earlier ones. The timeline is compiled once, when it is first read: adding n clips
 * one at a time compiles once, not n times.
 */
export declare const add: {
    (clip: Clip, position?: Position.Position, options?: AddOptions): (self: Timeline) => Timeline;
    (self: Timeline, clip: Clip, position?: Position.Position, options?: AddOptions): Timeline;
};
/**
 * Where each clip of a timeline was placed: its id (`<n>:<name>`, numbered in the order it was compiled) and the ms
 * it starts and ends at, in that order. A timeline of steps gives one window a step.
 */
export declare const windows: (timeline: Timeline) => ReadonlyArray<{
    readonly id: string;
    readonly start: number;
    readonly end: number;
}>;
/** A label at `at` (the end unless given): a time `Position.atLabel` names. */
export declare const label: {
    (name: string, at?: Position.Position): (self: Timeline) => Timeline;
    (self: Timeline, name: string, at?: Position.Position): Timeline;
};
/** The timeline in a fixed viewport: every scene takes its size, a camera frames into its safe box. */
export declare const inViewport: {
    (viewport: TimelineOptions["viewport"] & {}): (self: Timeline) => Timeline;
    (self: Timeline, viewport: TimelineOptions["viewport"] & {}): Timeline;
};
/** Words and when they are said, for clips placed on a cue (`m.onCue`). */
export interface NarrationCue {
    readonly word: string;
    readonly at: Duration.Input;
}
/** The timeline with its narration: clips placed on a word start when it is said. */
export declare const withNarration: {
    (cues: ReadonlyArray<NarrationCue>): (self: Timeline) => Timeline;
    (self: Timeline, cues: ReadonlyArray<NarrationCue>): Timeline;
};
/** What a `gen` body places clips with: labels, places of their own, cues and groups. */
export interface GenCursor {
    /** A label where the clip before ends. */
    readonly label: (name: string) => Clip;
    /** A clip `offset` after a label. */
    readonly at: (label: string, offset: Duration.Input, clip: Clip) => Clip;
    /** A clip with the one before (`offset` after its start). */
    readonly withPrev: (clip: Clip, offset?: Duration.Input) => Clip;
    /** A clip overlapping the end of the one before by `offset`. */
    readonly overlap: (offset: Duration.Input, clip: Clip) => Clip;
    /** A clip on a narrated word (`withNarration`), `offset` after it. */
    readonly onCue: (word: string, clip: Clip, offset?: Duration.Input) => Clip;
    readonly all: (clips: ReadonlyArray<Clip>) => Clip;
    readonly seq: (clips: ReadonlyArray<Clip>) => Clip;
    readonly stagger: typeof stagger;
}
/**
 * A timeline written as a generator: each clip yielded goes after the one before, unless the cursor gave it a place
 * of its own (`m.withPrev`, `m.overlap`, `m.at`, `m.onCue`). A clip is yielded as an Effect is in `Effect.gen`,
 * with `yield*` (a clip is iterable and gives itself once); a plain `yield` places it the same. Plain: it compiles
 * straight to a timeline.
 */
export declare const gen: (body: (m: GenCursor) => Generator<Clip, void, unknown>) => Timeline;
/**
 * A player for a clip or a timeline, in a scope (`Player.make`): playing from its start unless `autoplay` is false,
 * every scene in `viewport` when given. It replaces `Motion.live`.
 */
export declare const player: (initial?: Clip | Timeline, options?: {
    readonly viewport?: TimelineOptions["viewport"];
    readonly autoplay?: boolean | undefined;
}) => Effect.Effect<Players.Player, never, Scope.Scope>;
