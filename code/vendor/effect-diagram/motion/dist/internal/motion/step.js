import * as Units from "@effect-diagram/scene/Units";
import * as Array from "effect/Array";
import * as Inspectable from "effect/Inspectable";
import * as Option from "effect/Option";
import * as Pipeable from "effect/Pipeable";
/** The brand every timeline carries. */
export const TimelineTypeId = "~effect-diagram/motion/Timeline";
// ── Clips ───────────────────────────────────────────────────────────────────────────────────────────
export const ClipTypeId = "~effect-diagram/motion/Clip";
/** Every keyframe channel, in the order a clip names them. */
export const KEYFRAME_CHANNELS = ["pose", "opacity", "blur", "trim"];
/** The keyframe channels some keyframes write. */
export const channelsOf = (keyframes) => Array.filter(KEYFRAME_CHANNELS, (c) => Array.some(keyframes, (k) => k[c] !== undefined));
/**
 * The id of a copy of `base` motion draws (`<base>~<tag>`): a flash's `id~flash0`, a camera's `~camera`, a host
 * group's `id~o1`. One form, so a copy never takes a mark's own id.
 */
export const copyId = (base, tag) => `${base}~${tag}`;
/** The first copy id of `base` (`~<prefix>1`, `~<prefix>2`...) that `taken` doesn't hold. */
export const freshCopyId = (base, prefix, taken) => {
    let n = 1;
    while (taken.has(copyId(base, `${prefix}${n}`)))
        n++;
    return copyId(base, `${prefix}${n}`);
};
/** Whether a mark answers to a name: its id, its part's key, or a part it shows. */
export const answers = (m, name) => m.id === name || m.part === name || m.parts?.includes(name) === true;
/** Whether a name picks something in a scene: a mark that answers to it, or a group by id. */
export const picksIn = (scene, name) => Array.some(scene.marks, (m) => answers(m, name)) ||
    (scene.groups !== undefined && Array.some(scene.groups, (g) => g.id === name));
/** A time as given (`Duration.Input`, a number is ms), parsed once into ms and checked for its kind. */
export const ms = (input, kind = "clip") => Units.millisUnsafe(input, kind);
/**
 * The prototype one of motion's values is made on: Effect's `pipe`, and `toJSON`, `toString` and `inspect` as `json`
 * gives it, with `own` (its brand, its methods) over them.
 */
export const protoOf = (json, own) => Object.assign(Object.create(Pipeable.Prototype), {
    toJSON() {
        return json(this);
    },
    toString() {
        return Inspectable.toStringUnknown(json(this));
    },
    [Inspectable.NodeInspectSymbol]() {
        return json(this);
    }
}, own);
/** When the narration says `word` first, if it does: where a step's `Cue` start and a clip's `Cue` anchor both go. */
export const cueAt = (narration, word) => Option.map(Array.findFirst(narration, (w) => w.word === word), (w) => w.time);
const offsetOf = (s) => s.offset !== undefined && Number.isFinite(s.offset) ? s.offset : 0;
/** When a step starts: a time that is not finite, or a word nobody says, leaves it where it would have started. */
export const startOf = (s, narration, at) => {
    if (s === undefined)
        return at.parallel ? at.origin : at.cursor;
    switch (s._tag) {
        case "After":
            return at.cursor + offsetOf(s);
        case "With":
            return at.previous + offsetOf(s);
        case "At":
            return Number.isFinite(s.time) ? s.time : at.cursor;
        case "Cue":
            return Option.match(cueAt(narration, s.word), {
                onNone: () => at.cursor,
                onSome: (time) => time + offsetOf(s)
            });
    }
};
/**
 * Every leaf where it starts and ends, in the order the steps give them, and each top-level step's window. `length`
 * says how long a leaf placed at `start` lasts (a show's depends on the shows before it).
 */
export const place = (steps, narration, length) => {
    const spots = [];
    const windows = [];
    // A group's window, and where what follows it starts: a parallel's end, a sequence's last step's end (so
    // `after` sequencing is associative, negative offsets included).
    const walk = (list, at, top, path) => {
        let cursor = at.cursor;
        let previous = at.previous;
        let end = at.origin;
        Array.forEach(list, (step, i) => {
            const start = startOf(step.start, narration, { ...at, cursor, previous });
            const here = `${path}/${i}`;
            const t = top ?? i;
            let w;
            let tail;
            if (step._tag === "Parallel" || step._tag === "Sequence") {
                const inner = { cursor: start, previous: start, origin: start, parallel: step._tag === "Parallel" };
                const g = walk(step.steps, inner, t, `${here}/steps`);
                w = { start: g.start, end: g.end };
                tail = step._tag === "Sequence" ? g.tail : g.end;
            }
            else {
                w = { start, end: start + length(step, start) };
                tail = w.end;
                spots.push({ ...w, step, top: t, path: here });
            }
            if (top === undefined)
                windows.push(w);
            previous = w.start;
            cursor = tail;
            end = Math.max(end, w.end);
        });
        return { start: at.origin, end, tail: list.length === 0 ? at.origin : cursor };
    };
    walk(steps, { cursor: 0, previous: 0, origin: 0, parallel: false }, undefined, "/steps");
    return { spots, windows };
};
