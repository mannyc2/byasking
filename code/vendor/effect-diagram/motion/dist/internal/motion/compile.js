import * as Problem from "@effect-diagram/doc/Problem";
import * as Scene from "@effect-diagram/scene/Scene";
import * as Visual from "@effect-diagram/scene/Visual";
import * as Array from "effect/Array";
import * as Option from "effect/Option";
import * as Predicate from "effect/Predicate";
import * as String from "effect/String";
import { clipOf, delaysOf, lengthOf, make, nameOf, nodeOf, specNode } from "./clip.js";
import { clamp01 } from "./curve.js";
import { HIGHLIGHT_DIM } from "./presets.js";
import { answers, channelsOf, copyId, cueAt, ms, place } from "./step.js";
import { insideOf, lazily, lengthOf as stepLength, placedOf, timeline } from "./timeline.js";
import { durationOf } from "./tween.js";
const isVisualRef = (u) => Predicate.hasProperty(u, Visual.RefTypeId);
const isMany = (t) => Array.isArray(t);
const isPartRef = (u) => Predicate.hasProperty(u, "collection") && Predicate.hasProperty(u, "id") && Predicate.isString(u.id);
const isBox = (u) => Predicate.hasProperty(u, "width") && Predicate.hasProperty(u, "height");
/** A selection's marks on a scene: by id, role, class and collection (its model's `where` and `type` need a model). */
const selected = (select, scene) => Array.map(Array.filter(scene.marks, (m) => (select.ids === undefined || select.ids.includes(m.id) ||
    (m.part !== undefined && select.ids.includes(m.part))) &&
    (select.role === undefined || m.role === select.role) &&
    (select.class === undefined || m.class === select.class) &&
    (select.collection === undefined || String.startsWith(`${select.collection}/`)(m.part ?? m.id))), (m) => m.id);
/** The names a target gives on a scene: ids of marks, parts and groups, as steps name them. */
export const namesOf = (target, scene) => {
    if (target === undefined)
        return [];
    if (Predicate.isString(target))
        return [target];
    if (isMany(target))
        return Array.dedupe(Array.flatMap(target, (t) => namesOf(t, scene)));
    if (isVisualRef(target))
        return [target.id];
    if (isPartRef(target))
        return [`${target.collection}/${target.id}`];
    return selected(target, scene);
};
/** The marks a step's names pick on a scene, by mark id, part or group. */
const picked = (scene, names) => Array.filter(scene.marks, (m) => Array.some(names, (name) => answers(m, name) || m.group === name));
const pathMark = (id, outline, color, width) => ({
    _tag: "Path",
    id,
    role: "decoration",
    outline,
    paint: { fill: "none", stroke: color, strokeWidth: width }
});
const ellipseOutline = (b) => Scene.polyline(Array.makeBy(48, (i) => {
    const a = (2 * Math.PI * i) / 48;
    return {
        x: b.x + b.width / 2 + (b.width / 2) * Math.cos(a),
        y: b.y + b.height / 2 + (b.height / 2) * Math.sin(a)
    };
}), { closed: true });
const rectOutline = (b) => Scene.polyline([
    { x: b.x, y: b.y },
    { x: b.x + b.width, y: b.y },
    { x: b.x + b.width, y: b.y + b.height },
    { x: b.x, y: b.y + b.height }
], { closed: true });
const VISIBILITY = ["visibility"];
const POSITION = ["position"];
/** What a leaf writes, when it writes what a timeline checks for overlaps. */
const writesOf = (node) => {
    switch (node._tag) {
        case "Reveal":
        case "Hide":
            return { channels: VISIBILITY, composite: "replace", overwrite: "none" };
        case "Animate":
            return {
                channels: channelsOf(node.keyframes),
                composite: node.composite ?? "replace",
                overwrite: node.overwrite ?? "none"
            };
        case "Along":
            return { channels: POSITION, composite: "replace", overwrite: "none" };
        default:
            return undefined;
    }
};
/** What a leaf acts on, named on the scene showing when it is placed. */
const targetOf = (node) => {
    switch (node._tag) {
        case "Show":
        case "Hold":
        case "Overlay":
            return undefined;
        case "Camera": {
            const focus = node.follow ?? node.focus;
            return node.reset === true || focus === "all" || isBox(focus) ? undefined : focus;
        }
        default:
            return node.target;
    }
};
/** A flash's span of its outline at `t` of `d` ms, its head `width` of the outline ahead of its tail. */
const flashed = (t, d, width) => {
    const head = (d > 0 ? t / d : 1) * (1 + width);
    return [clamp01(head - width), clamp01(head)];
};
/** A frame's span of its outline at `t` of `d` ms: drawn on over the first half, taken off over the second. */
const circled = (t, d) => {
    const x = d > 0 ? t / d : 1;
    return x < 0.5 ? [0, clamp01(2 * x)] : [clamp01(2 * x - 1), 1];
};
const showStep = (node) => {
    const d = node.duration === undefined ? undefined : ms(node.duration);
    const transition = d === undefined ? node.transition : { ...node.transition, duration: d };
    return {
        _tag: "Show",
        scene: node.scene,
        ...(transition === undefined ? {} : { transition }),
        ...(node.preserveCamera === true ? { preserveCamera: true } : {})
    };
};
const entranceStep = (node, names) => {
    const d = ms(node.duration);
    const s = node.stagger;
    const stagger = s === undefined ? undefined : Predicate.isNumber(s) ? ms(s) : Math.max(0, s.lagRatio) * d;
    const common = {
        targets: names,
        duration: d,
        ...(node.preset === undefined ? {} : { preset: node.preset }),
        ...(node.curve === undefined ? {} : { easing: node.curve }),
        ...(stagger === undefined ? {} : { stagger })
    };
    return node._tag === "Reveal" ? { _tag: "Reveal", ...common } : { _tag: "Hide", ...common };
};
const flashStep = (node, names, scene, id) => {
    const d = ms(node.duration);
    const width = clamp01(node.width ?? 0.2);
    const color = node.color ?? "accent";
    const outlines = Array.map(picked(scene, names), (m) => Scene.outline(m));
    return overlayStep(d, (t) => {
        const [from, to] = flashed(t, d, width);
        return to <= from
            ? []
            : Array.map(outlines, (o, i) => pathMark(copyId(id, `flash${i}`), Scene.trim(o, from, to), color, 3));
    });
};
const circleStep = (node, names, scene, id) => {
    const d = ms(node.duration);
    const color = node.color ?? "accent";
    const marks = picked(scene, names);
    const box = marks.length === 0 ? undefined : Scene.bounds(marks);
    const pad = node.padding ?? 8;
    const o = box === undefined
        ? undefined
        : (node.shape === "ellipse" ? ellipseOutline : rectOutline)({
            x: box.x - pad,
            y: box.y - pad,
            width: box.width + 2 * pad,
            height: box.height + 2 * pad
        });
    return overlayStep(d, (t) => {
        if (o === undefined)
            return [];
        const [from, to] = circled(t, d);
        return to <= from ? [] : [pathMark(copyId(id, "circle"), Scene.trim(o, from, to), color, 2)];
    });
};
/** Marks a clip draws over the scene, none for less motion. */
const overlayStep = (duration, at) => ({
    _tag: "Overlay",
    duration,
    at,
    reduced: () => []
});
const cameraStep = (node, names, scene) => {
    const d = ms(node.duration);
    if (node.reset === true) {
        return {
            _tag: "Camera",
            frame: { x: 0, y: 0, width: scene.width, height: scene.height },
            duration: d,
            padding: 0,
            ...(node.curve === undefined ? {} : { easing: node.curve })
        };
    }
    const focus = node.follow ?? node.focus;
    const frame = focus === undefined || focus === "all"
        ? "all"
        : isBox(focus)
            ? focus
            : names.length === 0
                ? "all"
                : names;
    return {
        _tag: "Camera",
        frame,
        duration: d,
        ...(node.padding === undefined ? {} : { padding: node.padding }),
        ...(node.zoom === undefined ? {} : { minZoom: node.zoom, maxZoom: node.zoom }),
        ...(node.rotate === undefined ? {} : { rotate: node.rotate }),
        ...(node.curve === undefined ? {} : { easing: node.curve }),
        ...(node.follow === undefined ? {} : { follow: true }),
        ...(node.mode === undefined ? {} : { mode: node.mode }),
        ...(node.rho === undefined ? {} : { rho: node.rho })
    };
};
const alongStep = (node, names) => {
    const d = ms(node.duration);
    const leg = (mark) => ({
        _tag: "Along",
        mark,
        through: node.path,
        duration: d,
        ...(node.from === undefined ? {} : { from: node.from }),
        ...(node.to === undefined ? {} : { to: node.to })
    });
    return names.length === 1 && names[0] !== undefined
        ? leg(names[0])
        : { _tag: "Parallel", steps: Array.map(names, leg) };
};
/** The step a leaf is, once its target's names, the scene showing and its own id are known: the one compile switch. */
const stepOf = (node, names, scene, id) => {
    switch (node._tag) {
        case "Show":
            return showStep(node);
        case "Hold":
            return { _tag: "Hold", duration: ms(node.duration) };
        case "Reveal":
        case "Hide":
            return entranceStep(node, names);
        case "Animate":
            return {
                _tag: "Animate",
                targets: names,
                keyframes: node.keyframes,
                duration: ms(node.duration),
                composite: node.composite ?? "replace",
                overwrite: node.overwrite ?? "none",
                ...(node.curve === undefined ? {} : { easing: node.curve })
            };
        case "Emphasis":
            return {
                _tag: "Emphasis",
                targets: names,
                preset: node.preset,
                duration: ms(node.duration),
                ...(node.amount === undefined ? {} : { amount: node.amount })
            };
        case "Spotlight":
            // A highlight dims the rest by `HIGHLIGHT_DIM` at amount 1: this amount leaves the rest at `dimOpacity`.
            return {
                _tag: "Emphasis",
                targets: names,
                preset: "highlight",
                duration: ms(node.duration),
                amount: (1 - clamp01(node.dimOpacity ?? 0.3)) / HIGHLIGHT_DIM
            };
        case "PassingFlash":
            return flashStep(node, names, scene, id);
        case "Circumscribe":
            return circleStep(node, names, scene, id);
        case "Camera":
            return cameraStep(node, names, scene);
        case "Along":
            return alongStep(node, names);
        case "Overlay":
            return {
                _tag: "Overlay",
                duration: node.duration,
                at: node.at,
                ...(node.reduced === undefined ? {} : { reduced: node.reduced }),
                ...(node.scene === undefined ? {} : { scene: node.scene })
            };
    }
};
const shift = (s, by) => {
    const moved = s.start?._tag === "At" ? { ...s, start: { _tag: "At", time: s.start.time + by } } : s;
    return moved._tag === "Parallel" || moved._tag === "Sequence"
        ? { ...moved, steps: Array.map(moved.steps, (c) => shift(c, by)) }
        : moved;
};
/** Where a placed step sits: placed as the step engine places it, a show lasting no time when it is the first. */
const windowOf = (s, ctx) => {
    const starts = Array.map(ctx.shows, (x) => x.start);
    const placed = place([s], ctx.options.narration ?? [], (leaf, start) => {
        if (leaf._tag !== "Show")
            return stepLength(leaf);
        const later = Array.some(starts, (t) => t <= start);
        starts.push(start);
        return later ? durationOf(leaf.transition) : 0;
    });
    for (const spot of placed.spots) {
        if (spot.step._tag === "Show")
            ctx.shows.push({ start: spot.start, scene: spot.step.scene });
    }
    return placed.windows[0] ?? { start: 0, end: 0 };
};
/** The scene showing at a time, as compiled so far. */
const showingAt = (ctx, time) => {
    let scene;
    for (const s of ctx.shows)
        if (s.start <= time)
            scene = s.scene;
    return scene ?? ctx.shows[0]?.scene ?? Scene.empty(0, 0);
};
/** When an anchor puts a clip of `self` ms, after `prev` and with the timeline ending at `end` so far. */
const resolve = (anchor, prev, end, self, ctx, at) => {
    const finite = (x) => (globalThis.Number.isFinite(x) ? x : 0);
    if (anchor === undefined)
        return prev.tail;
    switch (anchor._tag) {
        case "AfterPrevious":
            return prev.tail + finite(anchor.offsetMs);
        case "WithPrevious":
            return prev.start + finite(anchor.offsetMs);
        case "AtEnd":
            return end + finite(anchor.offsetMs);
        case "Absolute":
            return finite(anchor.atMs);
        case "Percent":
            return anchor.of === "previous"
                ? prev.start + ((prev.end - prev.start) * finite(anchor.percent)) / 100
                : prev.tail + (self * finite(anchor.percent)) / 100;
        case "AtLabel": {
            const t = ctx.labels.get(anchor.label);
            if (t !== undefined)
                return t + finite(anchor.offsetMs);
            ctx.problems.push(Problem.make("motion/unknown-label", at, `no label is named ${anchor.label}`));
            return end;
        }
        case "Cue": {
            const said = cueAt(ctx.options.narration ?? [], anchor.word);
            if (Option.isSome(said))
                return said.value + finite(anchor.offsetMs);
            ctx.problems.push(Problem.make("motion/unknown-cue", at, `the narration never says ${anchor.word}`));
            return prev.tail;
        }
    }
};
/** A step placed at `start` as clip `id`: out, and its window kept. */
const emit = (step, id, start, ctx) => {
    const placed = { ...step, start: { _tag: "At", time: start } };
    ctx.out.push(placed);
    const w = windowOf(placed, ctx);
    ctx.clips.push({ id, ...w });
    return w;
};
/** A leaf placed at `start`: its target named on the scene showing then, its step out, what it writes kept. */
const compileLeaf = (node, start, ctx) => {
    const id = `${ctx.count++}:${nameOf(node)}`;
    const scene = showingAt(ctx, start);
    const names = namesOf(targetOf(node), scene);
    const built = stepOf(node, names, scene, id);
    const step = built._tag === "Animate"
        ? {
            ...built,
            composite: ctx.override.composite ?? built.composite,
            overwrite: ctx.override.overwrite ?? built.overwrite
        }
        : built;
    const w = emit(step, id, start, ctx);
    if (node._tag === "Overlay") {
        if (node.dynamic === true)
            ctx.dynamic = true;
        else if (node.dynamic !== false)
            ctx.asks.push(node.dynamic);
        if (node.manifest !== undefined)
            ctx.scenes.push(node.manifest);
    }
    const writes = writesOf(node);
    if (writes !== undefined) {
        const composite = ctx.override.composite ?? writes.composite;
        const overwrite = ctx.override.overwrite ?? writes.overwrite;
        for (const name of names)
            ctx.writes.push({ ...writes, composite, overwrite, id, name, ...w });
    }
    return { ...w, tail: w.end, label: false };
};
/** A clip placed at `start`: its steps out, its id and window kept, and its window and tail. */
const compileAt = (node, start, ctx, at) => {
    switch (node._tag) {
        case "Steps": {
            const steps = Array.map(node.steps, (s) => shift(s, start));
            const w = emit({ _tag: "Sequence", steps }, `${ctx.count++}:${nameOf(node)}`, start, ctx);
            if (Array.some(node.steps, (s) => s._tag === "Overlay"))
                ctx.dynamic = true;
            return { ...w, tail: w.end, label: false };
        }
        case "Label":
            ctx.labels.set(node.name, start);
            return { start, end: start, tail: start, label: true };
        case "At":
            return compileAt(node.clip, start, ctx, at);
        case "All":
        case "Stagger": {
            const ds = node._tag === "Stagger" ? delaysOf(node) : [];
            let end = start;
            Array.forEach(node.clips, (c, i) => {
                end = Math.max(end, compileAt(c, start + (ds[i] ?? 0), ctx, `${at}/clips/${i}`).end);
            });
            return { start, end, tail: end, label: false };
        }
        case "Seq": {
            let prev = { start, end: start, tail: start, label: false };
            let end = start;
            Array.forEach(node.clips, (c, i) => {
                const here = `${at}/clips/${i}`;
                const t = c._tag === "At" ? resolve(c.anchor, prev, end, lengthOf(c), ctx, here) : prev.tail;
                const p = compileAt(c, t, ctx, here);
                end = Math.max(end, p.end);
                if (!p.label)
                    prev = p;
            });
            return { start, end, tail: prev.tail, label: false };
        }
        default:
            return compileLeaf(node, start, ctx);
    }
};
const overlaps = (writes) => {
    const out = [];
    Array.forEach(writes, (b, j) => {
        if (b.composite !== "replace" || b.overwrite !== "none")
            return;
        for (const a of writes.slice(0, j)) {
            const from = Math.max(a.start, b.start);
            const to = Math.min(a.end, b.end);
            if (a.id === b.id || a.name !== b.name || a.composite !== "replace" || to <= from)
                continue;
            const shared = Array.filter(b.channels, (c) => a.channels.includes(c));
            if (shared.length === 0)
                continue;
            out.push(Problem.make("motion/overlap", `/clips/${b.id}`, `${b.id} and ${a.id} both replace the ${Array.join(shared, " and ")} of ${b.name} from ${from} to ${to} ms: ` +
                `give the later one overwrite "auto" or "all", or composite "add"`));
        }
    });
    return out;
};
/** A source compiled: each clip placed, its steps handed to the step engine with what compiling found. */
export const compile = (source) => {
    const ctx = {
        options: source.options,
        out: [],
        shows: [],
        labels: new Map(),
        problems: [],
        writes: [],
        clips: [],
        scenes: [],
        override: {},
        dynamic: false,
        asks: [],
        count: 0
    };
    let prev = { start: 0, end: 0, tail: 0, label: false };
    let end = 0;
    Array.forEach(source.entries, (e, i) => {
        const node = nodeOf(e.clip);
        const at = `/clips/${i}`;
        const start = resolve(node._tag === "At" ? node.anchor : e.position, prev, end, e.clip.durationMs, ctx, at);
        ctx.override = { composite: e.composite, overwrite: e.overwrite };
        const p = compileAt(node, start, ctx, at);
        end = Math.max(end, p.end);
        if (!p.label)
            prev = p;
    });
    const meta = {
        labels: ctx.labels,
        problems: [...ctx.problems, ...overlaps(ctx.writes)],
        clips: ctx.clips,
        dynamic: ctx.dynamic || ctx.asks.length === 0 ? ctx.dynamic : () => Array.some(ctx.asks, (ask) => ask()),
        scenes: ctx.scenes,
        source
    };
    return timeline(ctx.out, source.options, source.fade, undefined, meta);
};
const LINK = /*#__PURE__*/ Symbol.for("effect-diagram/Motion/link");
const isLinked = (tl) => Predicate.hasProperty(tl, LINK);
/** The source of a timeline compiled as it is; one built from steps is its steps as one clip, at 0. */
const compiledSource = (tl) => {
    const inside = insideOf(tl);
    return inside.meta.source ?? {
        entries: tl.steps.length === 0 ? [] : [{ clip: clipOf(tl), position: { _tag: "Absolute", atMs: 0 } }],
        options: inside.options,
        ...(inside.fade === undefined ? {} : { fade: inside.fade })
    };
};
/** The source a chain of changes ends at: walked back to a compiled timeline, then replayed in order, once. */
const replay = (last) => {
    const links = [last];
    let at = last.prev;
    while (isLinked(at)) {
        links.push(at[LINK]);
        at = at[LINK].prev;
    }
    const root = compiledSource(at);
    const entries = [...root.entries];
    let options = root.options;
    for (const link of Array.reverse(links)) {
        if (link._tag === "Add")
            entries.push(link.entry);
        else
            options = { ...options, ...link.options };
    }
    return { ...root, entries, options };
};
/** The source a timeline was compiled from, or will be once it is read. */
export const sourceOf = (tl) => (isLinked(tl) ? replay(tl[LINK]) : compiledSource(tl));
/** The timeline a change makes: compiled when it is first read. */
const linked = (link) => lazily(() => placedOf(compile(replay(link))), { [LINK]: link });
/** A clip added to a timeline at its place. */
export const append = (prev, entry) => linked({ _tag: "Add", prev, entry });
/** A timeline with options over its own (its viewport, its narration). */
export const withOptions = (prev, options) => linked({ _tag: "Options", prev, options });
/** A source with options over its own. */
export const sourceWith = (source, options) => ({
    ...source,
    options: { ...source.options, ...options }
});
/** The clips' ids and windows of a timeline, as compiled; for one built from steps, each top-level step's. */
export const clipsOf = (tl) => {
    const placed = placedOf(tl);
    const inside = insideOf(placed);
    return inside.meta.clips ?? Array.map(placed.windows, (w, i) => ({ id: `${i}:${tl.steps[i]?._tag ?? "step"}`, ...w }));
};
/** A timeline from its spec, compiled as the clip constructors compile: each clip spec the node it is. */
export const fromSpec = (spec) => compile({
    entries: Array.map(spec.clips, (e) => ({ clip: make(specNode(e.clip)), position: e.position })),
    options: {
        ...(spec.viewport === undefined ? {} : { viewport: spec.viewport }),
        ...(spec.narration === undefined ? {} : { narration: spec.narration })
    }
});
