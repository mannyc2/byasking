/**
 * Clips as data (spec 03 §3.5). A clip is a piece of motion with no place yet, held as a `Node`: a step to be placed (a
 * show, a reveal, an animation, a camera...), a group of clips (`All`, `Seq`, `Stagger`), a label, or a clip with a
 * place of its own (`At`: `m.at`, `m.onCue`). The nodes a file or a model can write are the spec's (`ClipSpec`,
 * decoded by `SpecSchema`), and each is a node as it is; the rest carry code (an overlay's function, a curve, a ref, a
 * timeline's steps). The constructors make nodes; `compile.ts` compiles them, with one switch.
 */
import * as Scene from "@effect-diagram/scene/Scene";
import * as Viewport from "@effect-diagram/scene/Viewport";
import * as Array from "effect/Array";
import * as Number from "effect/Number";
import * as Option from "effect/Option";
import * as Predicate from "effect/Predicate";
import * as Schema from "effect/Schema";
import * as String from "effect/String";
import { PositionSchema } from "../../Position.js";
import { delays } from "./presets.js";
import { ClipTypeId, ms, protoOf } from "./step.js";
import { DURATION } from "./tween.js";
/** A clip's name: what it is, as `Clip.id` says (`reveal`, `passingFlash`, `label:intro`...). */
export const nameOf = (node) => {
    switch (node._tag) {
        case "Overlay":
            return node.name;
        case "Label":
            return `label:${node.name}`;
        case "At":
            return nameOf(node.clip);
        case "Steps":
            return "timeline";
        case "PassingFlash":
            return "passingFlash";
        default:
            return String.toLowerCase(node._tag);
    }
};
/** The delays of a stagger's clips, in ms from its start. */
export const delaysOf = (node) => delays(node.clips.length, {
    each: ms(node.each),
    ...(node.from === undefined ? {} : { from: node.from }),
    ...(node.curve === undefined ? {} : { easing: node.curve }),
    ...(node.seed === undefined ? {} : { seed: node.seed })
});
/** A clip's length in ms, alone; its times checked as they are read. */
export const lengthOf = (node) => {
    switch (node._tag) {
        case "Show":
            return node.duration === undefined ? DURATION : ms(node.duration);
        case "Label":
            return 0;
        case "At":
            return lengthOf(node.clip);
        case "All":
            return Math.max(0, ...Array.map(node.clips, lengthOf));
        case "Seq":
            return Array.reduce(node.clips, 0, (n, c) => n + lengthOf(c));
        case "Stagger": {
            const ds = delaysOf(node);
            return Math.max(0, ...Array.map(node.clips, (c, i) => (ds[i] ?? 0) + lengthOf(c)));
        }
        case "Steps":
        case "Overlay":
            // Made in code alone, their lengths given as they are (a signal's may be endless).
            return Math.max(0, node.duration);
        default:
            return ms(node.duration);
    }
};
const ClipProto = /*#__PURE__*/ protoOf((c) => ({ _id: "Clip", id: c.id, durationMs: c.durationMs, body: c.node._tag }), {
    [ClipTypeId]: ClipTypeId,
    *[Symbol.iterator]() {
        yield this;
    }
});
/** A node as a clip: its length worked out, unless the caller knows it. */
export const make = (node, durationMs = lengthOf(node)) => Object.assign(Object.create(ClipProto), { id: nameOf(node), durationMs: Math.max(0, durationMs), node });
/** Whether a value is a clip. Total: any value may be asked. */
export const isClip = (u) => Predicate.hasProperty(u, ClipTypeId) && u[ClipTypeId] === ClipTypeId;
const isImpl = (c) => Predicate.hasProperty(c, "node");
/** A clip's node: what it is, as data (a clip made elsewhere is nothing). */
export const nodeOf = (c) => (isImpl(c) ? c.node : { _tag: "Seq", clips: [] });
// ── Constructors ────────────────────────────────────────────────────────────────────────────────────
const sceneOf = (s) => (Scene.isScene(s) ? s : s.scene);
const isLag = (s) => Predicate.hasProperty(s, "lagRatio") && Predicate.isNumber(s.lagRatio);
/** A scene shown, by `transition` from the scene before; a fresh camera unless `preserveCamera`. */
export const show = (scene, options) => {
    const given = options?.duration ?? options?.transition?.duration;
    return make({
        _tag: "Show",
        scene: sceneOf(scene),
        duration: given === undefined ? undefined : ms(given),
        transition: options?.transition,
        preserveCamera: options?.preserveCamera
    });
};
/** One scene morphing into another: `from` shown, then `to` by a transition (`options`). */
export const morph = (from, to, options) => seq([show(from), show(to, options === undefined ? undefined : { transition: options })]);
/** Nothing for a while. */
export const hold = (duration) => make({ _tag: "Hold", duration: ms(duration) });
const entering = (_tag) => (target, options) => {
    const s = options.stagger;
    return make({
        _tag,
        target,
        duration: ms(options.duration),
        preset: options.preset,
        curve: options.curve,
        stagger: s === undefined ? undefined : isLag(s) ? { lagRatio: s.lagRatio } : ms(s)
    });
};
/** Targets appear on the scene already drawn, hidden until then, by `preset`; `stagger` by ms or `lagRatio`. */
export const reveal = /*#__PURE__*/ entering("Reveal");
/** Targets leave by `preset`, and stay gone. */
export const hide = /*#__PURE__*/ entering("Hide");
/**
 * Targets moved, faded, blurred or drawn through keyframes; the last holds after. It replaces what earlier clips write
 * to the same channels from its start (`composite: "replace"`, the default) or lays over it (`add`, `accumulate`);
 * `overwrite` says it cuts them, so overlapping is meant (else overlapping `replace` clips are a problem).
 */
export const animate = (target, keyframes, options) => make({
    _tag: "Animate",
    target,
    keyframes,
    duration: ms(options.duration),
    curve: options.curve,
    composite: options.composite,
    overwrite: options.overwrite
});
/** Targets stressed and back (`amount`, 1 unless given). */
export const emphasis = (target, preset, options) => make({ _tag: "Emphasis", target, preset, duration: ms(options.duration), amount: options.amount });
/** A flash of light travelling along each target's outline (Manim's `ShowPassingFlash`): `width` a share of it. */
export const passingFlash = (target, options) => make({ _tag: "PassingFlash", target, duration: ms(options.duration), width: options.width, color: options.color });
/** A frame drawn around the targets and taken away again (Manim's `Circumscribe`). */
export const circumscribe = (target, options) => make({
    _tag: "Circumscribe",
    target,
    duration: ms(options.duration),
    color: options.color,
    padding: options.padding,
    shape: options.shape
});
/** The targets lifted and everything else dimmed to `dimOpacity` (0.3), and back. */
export const spotlight = (target, options) => make({ _tag: "Spotlight", target, duration: ms(options.duration), dimOpacity: options.dimOpacity });
/**
 * A camera onto `focus` (targets, a box, or `"all"` drawn; the whole scene unless given), following `follow`'s
 * targets as they move, at `zoom`, turned `rotate`, flying by `mode` (van Wijk–Nuij with its `rho`, or log-zoom; the
 * boxes mixed when none); `"reset"` back to the whole scene.
 */
export const camera = (target, resetOptions) => target === "reset"
    ? make({
        _tag: "Camera",
        reset: true,
        duration: ms(resetOptions?.duration ?? DURATION),
        curve: resetOptions?.curve
    })
    : make({ ...target, _tag: "Camera", duration: ms(target.duration) });
/** Each target mark moved at even speed through named points or along an outline, `from` to `to` of its length. */
export const along = (target, path, options) => make({ _tag: "Along", target, path, duration: ms(options.duration), from: options.from, to: options.to });
/** Marks drawn over the scene by `at` (ms into the clip); `reduced` is their form for less motion. */
export const overlay = (options) => make({
    _tag: "Overlay",
    name: "overlay",
    duration: ms(options.duration),
    at: options.at,
    reduced: options.reduced,
    dynamic: true
});
/** An overlay as a clip: what the signal clips (`clipSignal.ts`) make. */
export const overlayClip = (node) => make(node);
/** Clips that start together; it ends with the last. */
export const all = (clips) => make({ _tag: "All", clips: Array.map(clips, nodeOf) }, Math.max(0, ...Array.map(clips, (c) => c.durationMs)));
/** Clips one after another; it ends with the last. */
export const seq = (clips) => make({ _tag: "Seq", clips: Array.map(clips, nodeOf) }, Array.reduce(clips, 0, (n, c) => n + c.durationMs));
/**
 * Clips taking turns: `each` ms apart, or `lagRatio` of their length apart (Manim's `LaggedStart`), from the first,
 * the last, the centre, the edges or shuffled (per `seed`); `curve` spreads the delays. One of `each` and `lagRatio`.
 */
export const stagger = (clips, options) => {
    const mean = Option.getOrElse(Number.divide(Number.sumAll(Array.map(clips, (c) => c.durationMs)), clips.length), () => 0);
    const node = {
        _tag: "Stagger",
        clips: Array.map(clips, nodeOf),
        each: options.lagRatio !== undefined ? Math.max(0, options.lagRatio) * mean : ms(options.each),
        from: options.from,
        curve: options.curve,
        seed: options.seed
    };
    const ds = delaysOf(node);
    return make(node, Math.max(0, ...Array.map(clips, (c, i) => (ds[i] ?? 0) + c.durationMs)));
};
/** A label at a clip's place: a time `atLabel` can name. */
export const labelClip = (name) => make({ _tag: "Label", name });
/** A clip with a place of its own, which wins over the place it is added at. */
export const anchored = (clip, anchor) => make({ _tag: "At", clip: nodeOf(clip), anchor }, clip.durationMs);
/** A timeline or a clip as a clip: a timeline's steps as one clip, their times counted from where it is placed. */
export const clipOf = (u) => isClip(u) ? u : make({ _tag: "Steps", steps: u.steps, duration: u.durationMs });
const TargetSchema = /*#__PURE__*/ Schema.Union([
    Schema.String,
    /*#__PURE__*/ Schema.Array(Schema.String)
]);
const Ms = /*#__PURE__*/ Schema.Finite.check(/*#__PURE__*/ Schema.isGreaterThanOrEqualTo(0));
const optKey = (s) => Schema.optionalKey(s);
const KeyframeSchema = /*#__PURE__*/ Schema.Struct({
    at: /*#__PURE__*/ optKey(Schema.Finite),
    pose: /*#__PURE__*/ optKey(/*#__PURE__*/ Schema.Struct({
        x: /*#__PURE__*/ optKey(Schema.Finite),
        y: /*#__PURE__*/ optKey(Schema.Finite),
        rotate: /*#__PURE__*/ optKey(Schema.Finite),
        scale: /*#__PURE__*/ optKey(Schema.Finite)
    })),
    opacity: /*#__PURE__*/ optKey(Schema.Finite),
    blur: /*#__PURE__*/ optKey(Schema.Finite),
    trim: /*#__PURE__*/ optKey(Schema.Finite)
});
const ClipSchema = /*#__PURE__*/ Schema.Union([
    /*#__PURE__*/ Schema.TaggedStruct("Show", {
        scene: Scene.Schema,
        duration: /*#__PURE__*/ optKey(Ms),
        preserveCamera: /*#__PURE__*/ optKey(Schema.Boolean)
    }),
    /*#__PURE__*/ Schema.TaggedStruct("Hold", { duration: Ms }),
    /*#__PURE__*/ Schema.Struct({
        _tag: /*#__PURE__*/ Schema.Literals(["Reveal", "Hide"]),
        target: TargetSchema,
        duration: Ms,
        preset: /*#__PURE__*/ optKey(Schema.String),
        stagger: /*#__PURE__*/ optKey(Ms)
    }),
    /*#__PURE__*/ Schema.TaggedStruct("Animate", {
        target: TargetSchema,
        keyframes: /*#__PURE__*/ Schema.Array(KeyframeSchema),
        duration: Ms,
        composite: /*#__PURE__*/ optKey(/*#__PURE__*/ Schema.Literals(["replace", "add", "accumulate"])),
        overwrite: /*#__PURE__*/ optKey(/*#__PURE__*/ Schema.Literals(["none", "auto", "all"]))
    }),
    /*#__PURE__*/ Schema.TaggedStruct("Emphasis", {
        target: TargetSchema,
        preset: /*#__PURE__*/ Schema.Literals(["pulse", "shake", "float", "tilt", "highlight"]),
        duration: Ms,
        amount: /*#__PURE__*/ optKey(Schema.Finite)
    }),
    /*#__PURE__*/ Schema.TaggedStruct("PassingFlash", { target: TargetSchema, duration: Ms }),
    /*#__PURE__*/ Schema.TaggedStruct("Circumscribe", { target: TargetSchema, duration: Ms }),
    /*#__PURE__*/ Schema.TaggedStruct("Spotlight", { target: TargetSchema, duration: Ms }),
    /*#__PURE__*/ Schema.TaggedStruct("Camera", {
        focus: /*#__PURE__*/ optKey(TargetSchema),
        zoom: /*#__PURE__*/ optKey(Schema.Finite),
        mode: /*#__PURE__*/ optKey(/*#__PURE__*/ Schema.Literals(["van-wijk-nuij", "log-zoom"])),
        rho: /*#__PURE__*/ optKey(Schema.Finite),
        duration: Ms
    }),
    /*#__PURE__*/ Schema.TaggedStruct("Label", { name: Schema.String }),
    /*#__PURE__*/ Schema.Struct({
        _tag: /*#__PURE__*/ Schema.Literals(["All", "Seq"]),
        clips: /*#__PURE__*/ Schema.Array(/*#__PURE__*/ Schema.suspend(() => ClipSchema))
    }),
    /*#__PURE__*/ Schema.TaggedStruct("Stagger", {
        clips: /*#__PURE__*/ Schema.Array(/*#__PURE__*/ Schema.suspend(() => ClipSchema)),
        each: Ms
    })
]);
/** A timeline as data, checked on decode. */
export const SpecSchema = /*#__PURE__*/ Schema.Struct({
    clips: /*#__PURE__*/ Schema.Array(
    /*#__PURE__*/ Schema.Struct({ clip: ClipSchema, position: /*#__PURE__*/ optKey(PositionSchema) })),
    viewport: /*#__PURE__*/ optKey(Viewport.Schema),
    narration: /*#__PURE__*/ optKey(
    /*#__PURE__*/ Schema.Array(/*#__PURE__*/ Schema.Struct({ word: Schema.String, time: Ms })))
});
/** A clip spec is the node it describes, as it is. */
export const specNode = (c) => c;
