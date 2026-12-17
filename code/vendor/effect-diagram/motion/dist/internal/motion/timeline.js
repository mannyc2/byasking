import * as Geometry from "@effect-diagram/scene/Geometry";
import * as Scene from "@effect-diagram/scene/Scene";
import * as Units from "@effect-diagram/scene/Units";
import * as Array from "effect/Array";
import * as Duration from "effect/Duration";
import * as Number from "effect/Number";
import * as Option from "effect/Option";
import * as Predicate from "effect/Predicate";
import * as Record from "effect/Record";
import { framed, intoOf, mapped, shoot, whole } from "./camera.js";
import { curveOf, nonNeg } from "./curve.js";
import { BUILTIN, delays, emphasis, entrance, keyframes, presetOf } from "./presets.js";
import { frameTime } from "./signal.js";
import { answers, channelsOf, copyId, freshCopyId, KEYFRAME_CHANNELS, ms, picksIn, place, protoOf, TimelineTypeId } from "./step.js";
import { namedIn, picker, touched, visible, wrapAll } from "./targets.js";
import { between, durationOf, FADE, reducedTransition, softly } from "./tween.js";
const PADDING = 24;
const INSIDE = /*#__PURE__*/ Symbol.for("effect-diagram/Motion/inside");
/** A state with `cuts` left as drawn: what a later animation that replaces those channels leaves of this one. */
const cut = (state, cuts) => ({
    ...state,
    pose: cuts.includes("pose") ? undefined : state.pose,
    opacity: cuts.includes("opacity") ? 1 : state.opacity,
    blur: cuts.includes("blur") ? 0 : state.blur,
    trim: cuts.includes("trim") ? undefined : state.trim
});
const json = (t) => ({
    _id: "Timeline",
    durationMs: t.durationMs,
    steps: t.steps.length,
    labels: Record.fromEntries(t.labels),
    problems: t.problems.length
});
const TimelineProto = /*#__PURE__*/ protoOf(json, { [TimelineTypeId]: TimelineTypeId });
/** Whether a value is a timeline: it carries the brand. Total: any value may be asked. */
export const isTimeline = (u) => Predicate.hasProperty(u, TimelineTypeId) && u[TimelineTypeId] === TimelineTypeId;
const pathOf = (scene, step) => {
    let o;
    if ("contours" in step.through) {
        if (Array.every(step.through.contours, (c) => c.points.length < 2))
            return undefined;
        o = step.through;
    }
    else {
        const stops = Array.flatMap(step.through, (name) => {
            const marks = Array.filter(scene.marks, (m) => answers(m, name));
            const p = scene.points[name] ?? (marks.length === 0 ? undefined : Geometry.center(Scene.bounds(marks)));
            return p === undefined ? [] : [p];
        });
        if (stops.length === 0)
            return undefined;
        o = Scene.polyline(stops);
    }
    if (step.from === undefined && step.to === undefined)
        return { outline: o, reverse: false };
    const from = step.from ?? 0;
    const to = step.to ?? 1;
    return from > to
        ? { outline: Scene.trim(o, to, from), reverse: true }
        : { outline: Scene.trim(o, from, to), reverse: false };
};
const acting = (step) => step._tag === "Reveal" || step._tag === "Hide" || step._tag === "Animate" || step._tag === "Emphasis";
/** How long a leaf lasts from its start: a staggered one until its last target is done. */
export const lengthOf = (step) => {
    const own = nonNeg(step.duration, 0);
    return acting(step) ? own + Math.max(0, Number.ReducerMax.combineAll(delays(step.targets.length, step.stagger))) : own;
};
const isBox = (f) => typeof f === "object" && "width" in f;
const isShow = (s) => s.step._tag === "Show";
const isCamera = (s) => s.step._tag === "Camera";
const isAlong = (s) => s.step._tag === "Along";
/** Whether some ids name a mark, a part or a group of the scene. */
const names = (scene, ids) => Array.some(ids, (id) => picksIn(scene, id));
/** What a camera frames in the scene showing as it starts: `home` when it names nothing there. */
const viewOf = (step, scene, home) => {
    const pad = nonNeg(step.padding, PADDING);
    const f = step.frame;
    const box = f === "all"
        ? Scene.boundsOf(scene, Array.map(scene.marks, (m) => m.id), pad)
        : isBox(f)
            ? mapped({ x: f.x - pad, y: f.y - pad, width: f.width + 2 * pad, height: f.height + 2 * pad }, scene.camera)
            : names(scene, f)
                ? Scene.boundsOf(scene, f, pad)
                : home;
    const max = step.maxZoom !== undefined && step.maxZoom > 0 ? step.maxZoom : Infinity;
    return {
        box: box.width > 0 && box.height > 0 ? box : home,
        rotate: step.rotate !== undefined && globalThis.Number.isFinite(step.rotate) ? step.rotate : 0,
        minZoom: Math.min(max, nonNeg(step.minZoom, 0)),
        maxZoom: max
    };
};
const isPlaced = (m) => INSIDE in m;
/** A placed timeline: one built here as it is, any other placed again from its steps. */
export const placedOf = (m) => (isPlaced(m) ? m : timeline(m.steps));
/** What a placed timeline keeps; for any other, what placing its steps again gives. */
export const insideOf = (m) => (isPlaced(m) ? m : timeline(m.steps))[INSIDE];
/** Each top-level step's window: a leaf's own (a show's as its transition made it), a group's from its leaves. */
const windowsOf = (steps, placed, spots) => {
    const ends = Array.map(placed, (w) => w.start);
    const own = Array.map(placed, () => undefined);
    for (const s of spots) {
        ends[s.top] = Math.max(ends[s.top] ?? s.end, s.end);
        if (steps[s.top] === s.step)
            own[s.top] = s;
    }
    return Array.map(placed, (w, t) => own[t] ?? { start: w.start, end: ends[t] ?? w.end });
};
/** A preset made ready: a name the timeline's or the built-in presets know, else the default, else `draw`. */
const ready = (preset, options) => {
    const find = (p) => p === undefined ? undefined : typeof p === "string" ? presetOf(p, options.presets) : p;
    return find(preset) ?? find(options.reveal) ?? BUILTIN.draw;
};
/** A state that leaves a target as drawn but for its pose. */
const REST = { pose: undefined, opacity: 1, blur: 0, wipe: undefined, trim: undefined };
/** The share of a window a time has reached, 1 for a window with no length. */
const share = (w, time) => (w.end > w.start ? Math.min(1, (time - w.start) / (w.end - w.start)) : 1);
/**
 * An overlay's scene with each group the host has a group of the same name renamed `id~o1` (`~o2` and on where that
 * is taken), its marks and its groups' parents following: a host's group is never one an overlay draws into.
 */
const apart = (host, over) => {
    const hosts = new Set(Array.map(host.groups ?? [], (g) => g.id));
    const own = over.groups ?? [];
    if (!Array.some(own, (g) => hosts.has(g.id)))
        return over;
    const taken = new Set([...hosts, ...Array.map(own, (g) => g.id)]);
    const names = new Map();
    for (const g of own) {
        if (!hosts.has(g.id))
            continue;
        const fresh = freshCopyId(g.id, "o", taken);
        taken.add(fresh);
        names.set(g.id, fresh);
    }
    const to = (id) => names.get(id) ?? id;
    return {
        ...over,
        groups: Array.map(own, (g) => ({ ...g, id: to(g.id), ...(g.parent !== undefined && { parent: to(g.parent) }) })),
        marks: Array.map(over.marks, (m) => (m.group === undefined ? m : { ...m, group: to(m.group) }))
    };
};
/** A scene with what an overlay draws over it: marks, or a scene's marks with its groups, palette and defs. */
const drawnOver = (host, drawn) => {
    if (!Scene.isScene(drawn))
        return Scene.overlay(host, drawn);
    const over = apart(host, drawn);
    const groups = over.groups === undefined || over.groups.length === 0
        ? host.groups
        : [...(host.groups ?? []), ...over.groups];
    const defs = over.defs === undefined ? host.defs : {
        fills: { ...over.defs.fills, ...host.defs?.fills },
        effects: { ...over.defs.effects, ...host.defs?.effects }
    };
    return {
        ...Scene.overlay(host, over.marks),
        ...(groups === undefined ? {} : { groups }),
        palette: { ...over.palette, ...host.palette },
        ...(defs === undefined ? {} : { defs })
    };
};
/**
 * Ids for a timeline's animations, from `<target>~a<start>`: two of one target from one time get ids of their own,
 * the second `~2`, the third `~3`.
 */
const animIds = () => {
    const seen = new Map();
    return (name, start) => {
        const base = copyId(name, `a${start}`);
        const n = (seen.get(base) ?? 0) + 1;
        seen.set(base, n);
        return n === 1 ? base : copyId(base, n);
    };
};
/** The acts a timeline's placed steps make: each target's reveals and hides, its animations, dimming and overlays. */
const gather = (spots, options, moving, fade) => {
    const vis = new Map();
    const anims = [];
    const dims = [];
    const overlays = [];
    const idOf = animIds();
    let order = 0;
    const visOf = (step, name, i, w) => {
        const dur = w.end - w.start;
        const e = entrance(ready(step.preset, options), dur, i, step.easing);
        // Less motion: what moves becomes a short fade from its start; lines fade instead of drawing.
        const lowered = moving
            ? { ...w, entrance: e }
            : e.kinetic
                ? { start: w.start, end: w.start + Math.min(fade, dur), entrance: entrance(BUILTIN.fade, dur, i, undefined) }
                : { ...w, entrance: { ...e, draw: false } };
        const list = vis.get(name) ?? [];
        list.push({ ...lowered, kind: step._tag === "Reveal" ? "reveal" : "hide", name, order: order++ });
        vis.set(name, list);
    };
    for (const spot of spots) {
        const step = spot.step;
        if (step._tag === "Overlay") {
            const at = step.scene ?? step.at;
            overlays.push({ ...spot, at: moving ? at : step.reduced ?? at });
        }
        if (!acting(step))
            continue;
        const dur = nonNeg(step.duration, 0);
        const ds = delays(step.targets.length, step.stagger);
        Array.forEach(step.targets, (name, i) => {
            const start = spot.start + (ds[i] ?? 0);
            const w = { start, end: start + dur };
            if (step._tag === "Reveal" || step._tag === "Hide")
                visOf(step, name, i, w);
            else if (step._tag === "Animate") {
                const frames = keyframes(step.keyframes, dur, step.easing);
                // Less motion keeps the fades and cuts to the end of the rest.
                const at = moving ? frames : (x) => ({ ...frames(1), opacity: frames(x).opacity });
                const cuts = step.overwrite === "all"
                    ? KEYFRAME_CHANNELS
                    : step.composite === "replace" || step.overwrite === "auto"
                        ? channelsOf(step.keyframes)
                        : [];
                anims.push({ ...w, name, id: idOf(name, w.start), at, hold: true, cuts });
            }
            else if (moving) {
                const f = emphasis(step.preset, dur, nonNeg(step.amount, 1));
                anims.push({
                    ...w,
                    name,
                    id: idOf(name, w.start),
                    hold: false,
                    at: (x) => ({ ...REST, pose: f(x).pose }),
                    cuts: []
                });
            }
        });
        if (step._tag === "Emphasis" && step.preset === "highlight") {
            const f = emphasis("highlight", dur, nonNeg(step.amount, 1));
            dims.push({ start: spot.start, end: spot.end, names: step.targets, at: (x) => f(x).dim });
        }
    }
    for (const list of vis.values())
        list.sort((a, b) => a.start - b.start || a.order - b.order);
    return { vis, anims, dims, overlays };
};
/** When reveals and hides are done: after the last reveal, unless something hides (what is hidden stays hidden). */
const settledAfter = (vis) => {
    const lists = [...vis.values()];
    return Array.some(lists, (l) => Array.some(l, (v) => v.kind === "hide"))
        ? Infinity
        : Math.max(-Infinity, Number.ReducerMax.combineAll(Array.flatMap(lists, (l) => Array.map(l, (v) => v.end))));
};
/** What the acts do to a scene at a time: reveals and hides, then what moves held in groups made for it, then dimming. */
const actOn = ({ anims, dims, vis }) => {
    const until = settledAfter(vis);
    // A scene is named once while it shows: its marks' events and the groups they name stay what they are.
    const kept = new WeakMap();
    const namedOf = (scene) => {
        const known = kept.get(scene);
        if (known !== undefined)
            return known;
        const made = namedIn(scene, vis);
        kept.set(scene, made);
        return made;
    };
    return (scene, time) => {
        if (time >= until && anims.length === 0 && dims.length === 0)
            return scene;
        const shown = time < until ? visible(scene, namedOf(scene), time) : { scene, wraps: [] };
        if (anims.length === 0 && dims.length === 0)
            return wrapAll(shown.scene, shown.wraps);
        let out = shown.scene;
        const moved = [];
        const on = Array.filter(anims, (a) => !(a.start > time || (!a.hold && time >= a.end)));
        Array.forEach(on, (a, i) => {
            let state = a.at(share(a, time));
            for (const b of on.slice(i + 1))
                if (b.name === a.name && b.cuts.length > 0)
                    state = cut(state, b.cuts);
            moved.push({ name: a.name, id: a.id, state });
            if (state.trim !== undefined)
                out = touched(out, picker(out, a.name), state.trim, 0);
        });
        for (const d of dims) {
            if (d.start > time || time >= d.end)
                continue;
            const picks = Array.map(d.names, (n) => picker(out, n));
            out = touched(out, (m) => Array.some(picks, (p) => p(m)), undefined, d.at(share(d, time)));
        }
        return wrapAll(out, [...moved, ...shown.wraps]);
    };
};
/**
 * What the reveals, hides, animations and emphasis do to a scene at a time (none, when nothing acts: every frame is
 * left as it is), and the overlays.
 */
const actsOf = (spots, options, moving, fade) => {
    const acts = gather(spots, options, moving, fade);
    const idle = acts.vis.size === 0 && acts.anims.length === 0 && acts.dims.length === 0;
    return { act: idle ? undefined : actOn(acts), overlays: acts.overlays };
};
export const timeline = (steps, options = {}, fade, wrapFirst, meta = {}) => {
    const moving = fade === undefined;
    const frame = options.viewport;
    const starts = [];
    const placed = place(steps, options.narration ?? [], (step, start) => {
        if (step._tag !== "Show")
            return lengthOf(step);
        const later = Array.some(starts, Number.isLessThanOrEqualTo(start));
        starts.push(start);
        return later ? durationOf(step.transition) : 0;
    });
    const spots = Array.copy(placed.spots);
    const rawShows = Array.map(Array.filter(Array.map(spots, (s, i) => ({ i, s })), (e) => isShow(e.s)), ({ i, s }) => ({
        i,
        start: s.start,
        step: s.step
    }));
    rawShows.sort((a, b) => a.start - b.start || a.i - b.i);
    const shows = [];
    // Each show after the first starts a fresh camera, unless it keeps the one before (`preserveCamera`).
    const resets = [];
    let last;
    Array.forEach(rawShows, ({ i, start, step }, k) => {
        const held = frame === undefined ? { scene: step.scene, home: whole(step.scene) } : framed(step.scene, frame);
        const raw = last === undefined
            ? undefined
            : moving
                ? between(last, held.scene, step.transition)
                : softly(last, held.scene, step.transition ?? {}, nonNeg(fade, FADE));
        const tr = raw !== undefined && k === 1 && wrapFirst !== undefined ? wrapFirst(raw) : raw;
        const w = { start, end: start + (tr?.durationMs ?? 0) };
        const spot = spots[i];
        if (spot !== undefined)
            spots[i] = { ...spot, ...w };
        last = held.scene;
        if (k > 0 && step.preserveCamera !== true)
            resets.push(w);
        shows.push(tr === undefined ? { ...w, ...held } : { ...w, ...held, transition: tr });
    });
    const windows = windowsOf(steps, placed.windows, spots);
    const end = Math.max(0, Number.ReducerMax.combineAll(Array.map(windows, (w) => w.end)));
    const empty = Scene.empty(frame?.width ?? 0, frame?.height ?? 0);
    const settled = (time) => Option.getOrUndefined(Array.findLast(shows, (s) => s.start <= time)) ?? shows[0] ??
        { scene: empty, home: whole(empty) };
    const { act, overlays } = actsOf(spots, options, moving, nonNeg(fade, FADE));
    const into = intoOf(frame);
    const byStart = (a, b) => a.start - b.start;
    const cameras = Array.map(Array.filter(spots, isCamera), (s) => ({ start: s.start, end: s.end, step: s.step }));
    const targets = Array.map(cameras.sort(byStart), (c) => {
        const { home, scene } = settled(c.start);
        return { ...c, scene, home, to: viewOf(c.step, scene, home), ease: curveOf(c.step.easing, c.end - c.start) };
    });
    const still = (scene) => ({ box: into ?? whole(scene), rotate: 0, minZoom: 0, maxZoom: Infinity });
    /** The last show after `from`, up to `to`, that starts a fresh camera. */
    const resetIn = (from, to) => Option.getOrUndefined(Array.findLast(resets, (r) => r.start > from && r.start <= to));
    const views = Array.map(targets, (c, i) => {
        const before = targets[i - 1];
        return {
            ...c,
            from: before !== undefined && resetIn(before.start, c.start) === undefined ? before.to : still(c.scene)
        };
    });
    const alongs = Array.map(Array.filter(spots, isAlong), (s) => ({ start: s.start, end: s.end, step: s.step }));
    const paths = Array.map(alongs.sort(byStart), (a) => ({ ...a, path: pathOf(settled(a.start).scene, a.step) }));
    const along = (scene, a, time) => {
        if (a.path === undefined)
            return scene;
        const raw = !moving || time >= a.end || a.end <= a.start ? 1 : (time - a.start) / (a.end - a.start);
        const { point } = Scene.pointAt(a.path.outline, { share: a.path.reverse ? 1 - raw : raw });
        return {
            ...scene,
            marks: Array.map(scene.marks, (m) => {
                if (m.id !== a.step.mark)
                    return m;
                const c = Geometry.center(Scene.bounds([m]));
                return Scene.move(m, { x: point.x - c.x, y: point.y - c.y });
            })
        };
    };
    const camera = (scene, c, time) => {
        const p = !moving || time >= c.end || c.end <= c.start ? 1 : c.ease((time - c.start) / (c.end - c.start));
        // A camera that follows frames its targets where they are now; any other, where they were as it started.
        const to = c.step.follow === true ? viewOf(c.step, scene, c.home) : c.to;
        const { mode, rho } = c.step;
        return shoot(scene, c.from, to, p, into, mode === undefined ? undefined : { mode, rho });
    };
    const seek = (time, withOverlays = true) => {
        const first = shows[0];
        let scene = first !== undefined && (first.start <= 0 || time >= first.start) ? first.scene : empty;
        for (const show of shows) {
            if (show.start > time)
                break;
            scene = show.transition !== undefined && time < show.end ? show.transition.sample(time - show.start) : show.scene;
        }
        if (act !== undefined)
            scene = act(scene, time);
        const over = withOverlays
            ? Array.filter(overlays, (o) => Number.between(time, { minimum: o.start, maximum: o.end }))
            : [];
        for (const o of over)
            scene = drawnOver(scene, o.at(time - o.start));
        for (const a of paths)
            if (a.start <= time)
                scene = along(scene, a, time);
        const view = Option.getOrUndefined(Array.findLast(views, (c) => c.start <= time));
        if (view === undefined)
            return scene;
        // A show since the camera started: the camera eases back to the whole scene over its transition, then is gone.
        const reset = resetIn(view.start, time);
        if (reset === undefined)
            return camera(scene, view, time);
        return !moving || time >= reset.end || reset.end <= reset.start
            ? scene
            : shoot(scene, view.to, still(scene), (time - reset.start) / (reset.end - reset.start), into);
    };
    // What its frames need: each shown scene, each camera's framing where it starts and where it rests (its zoom's
    // ends, so a picture is kept at the most pixels a camera shows it), and the scenes its signals say they draw.
    const manifest = () => Scene.manifestOf([
        ...Array.map(shows, (s) => s.scene),
        ...Array.flatMap(views, (v) => [seek(v.start, false), seek(v.end, false)]),
        ...Array.map(meta.scenes ?? [], (f) => f())
    ], typeof meta.dynamic === "function"
        ? meta.dynamic()
        : meta.dynamic ?? Array.some(spots, (s) => s.step._tag === "Overlay"));
    const fields = {
        durationMs: end,
        duration: Duration.millis(end),
        steps,
        viewport: frame,
        labels: meta.labels ?? new Map(),
        problems: meta.problems ?? [],
        manifest,
        seek,
        sample: (ms) => seek(ms),
        at: (time) => seek(ms(time, "offset")),
        atFrame: (i, fps) => seek(frameTime(i, fps)),
        windows,
        [INSIDE]: { options, meta, ...(fade === undefined ? {} : { fade }), spots, settled }
    };
    return Object.assign(Object.create(TimelineProto), fields);
};
/** Every field a placed timeline has: what a timeline compiled when first read reads through. */
const FIELDS = [
    "durationMs",
    "duration",
    "steps",
    "viewport",
    "labels",
    "problems",
    "manifest",
    "seek",
    "sample",
    "at",
    "atFrame",
    "windows",
    INSIDE
];
/**
 * A timeline placed when one of its fields is first read (`build`, once), with `own` fields of its own from the start:
 * what building on a timeline makes, so a chain of changes is compiled once, at its end.
 */
export const lazily = (build, own) => {
    let built;
    const force = () => (built ??= build());
    const self = Object.create(TimelineProto);
    for (const key of FIELDS)
        Object.defineProperty(self, key, { enumerable: true, get: () => force()[key] });
    return Object.assign(self, own);
};
export function reduced(m, o) {
    if (!isTimeline(m))
        return reducedTransition(m, o);
    const fade = nonNeg(o?.fade, FADE);
    const meta = isPlaced(m) ? m[INSIDE].meta : {};
    return timeline(m.steps, isPlaced(m) ? m[INSIDE].options : {}, fade, undefined, meta.source === undefined ? meta : { ...meta, source: { ...meta.source, fade } });
}
