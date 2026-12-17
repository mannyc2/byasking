/**
 * The plain half of `Scene` for whole scenes: an empty one and one of page boxes; marks found by id or part, the parts
 * and their boxes, a frame around some, and the surfaces things stand on (each where it is drawn: every group, pose
 * and the camera applied); and a scene laid over, moved, filtered, deformed or repainted. No Schema and no Effect.
 */
import * as Array from "effect/Array";
import * as Option from "effect/Option";
import * as Order from "effect/Order";
import * as Record from "effect/Record";
import * as Palettes from "../look/palettes.js";
import { bounds, finite, flat, ID, move, rad, times } from "./outline.js";
import { TypeId } from "./sceneTypes.js";
import { groupsOf, placed } from "./space.js";
const add = (map, key, value) => map.get(key)?.push(value) ?? map.set(key, [value]);
export const find = (scene, id) => Option.getOrUndefined(Array.findFirst(scene.marks, (m) => m.id === id));
const shows = (m, part) => m.part === part || (m.parts?.includes(part) ?? false);
export const ofPart = (scene, part) => Array.filter(scene.marks, (m) => shows(m, part));
// dprint-ignore: the fields of a scene with nothing drawn
export const empty = (width, height) => ({
    [TypeId]: TypeId, type: "empty", width, height, marks: [], title: "", description: "", provisional: false,
    fit: { form: "as-is", tried: [], given: undefined, needed: width, scale: 1, smallestText: 0, changes: [], problems: [] },
    look: "standard", palette: {}, engine: "none", layout: [], points: {}
});
export const fromPage = (boxes, space) => {
    const marks = Array.map(boxes, (b) => ({
        _tag: "Rect",
        id: b.id,
        part: b.id,
        role: "node",
        ...b[space],
        label: b.name ?? b.text
    }));
    const all = bounds(marks);
    return { ...empty(all.x + all.width, all.y + all.height), type: "page", marks };
};
export const parts = (scene) => {
    const by = new Map();
    for (const m of placed(scene).marks) {
        for (const p of new Set([m.part, ...(m.parts ?? [])]))
            if (p !== undefined)
                add(by, p, m);
    }
    const all = Array.flatMap(Array.fromIterable(by), ([part, marks]) => {
        const main = Option.getOrUndefined(Array.findFirst(marks, (m) => m._tag !== "Text")) ?? marks[0];
        const text = Array.findFirst(marks, (m) => m._tag === "Text");
        const label = main?.label ?? Option.getOrUndefined(Option.map(text, (t) => Array.join(t.lines, " "))) ?? part;
        return main === undefined ? [] : [{ part, role: main.role, label, box: bounds(marks) }];
    });
    return Array.sort(all, READING);
};
/** Reading order: top to bottom, then left to right, by whole pixels; then by part. */
const READING = /*#__PURE__*/ Order.combineAll([
    /*#__PURE__*/ Order.mapInput(Order.Number, ({ box }) => Math.round(box.y)),
    /*#__PURE__*/ Order.mapInput(Order.Number, ({ box }) => Math.round(box.x)),
    /*#__PURE__*/ Order.mapInput(Order.String, ({ part }) => part)
]);
const picks = (m, ids) => ids.includes(m.id) || Array.some(ids, (id) => shows(m, id));
const pad = (b, by) => ({
    x: b.x - by,
    y: b.y - by,
    width: b.width + by * 2,
    height: b.height + by * 2
});
export const boundsOf = (scene, ids, padding = 0) => {
    // A group id frames all the group holds: the marks whose chain of groups names it.
    if (ids === undefined)
        return pad(bounds(placed(scene).marks), padding);
    const grouped = scene.groups !== undefined && Array.some(scene.groups, (g) => ids.includes(g.id));
    const held = (i) => {
        const m = scene.marks[i];
        return m !== undefined && Array.some(groupsOf(scene, m), (g) => ids.includes(g.id));
    };
    const b = bounds(Array.filter(placed(scene).marks, (m, i) => picks(m, ids) || (grouped && held(i))));
    return pad(b, padding);
};
export const surfaces = (scene) => Array.sort(Array.map(Array.filter(placed(scene).marks, (m) => (m.role === "node" || m.role === "group") && m._tag !== "Text" && finite(flat(m).box)), (m) => {
    const b = flat(m).box;
    return { id: m.id, from: { x: b.x, y: b.y }, to: { x: b.x + b.width, y: b.y } };
}), LEFT_FIRST);
/** Left to right, by where a surface starts. */
const LEFT_FIRST = /*#__PURE__*/ Order.mapInput(Order.Number, (s) => s.from.x);
export const deform = (scene, ids, by) => {
    const skew = by.skew ?? 0;
    if (!(by.scale > 0) || !Number.isFinite(by.scale) || !Number.isFinite(skew) || Math.abs(skew % 180) === 90) {
        return scene;
    }
    const tan = Math.tan(rad(skew));
    const sy = by.scale ** -by.keep;
    if (!Number.isFinite(tan) || !Number.isFinite(sy))
        return scene;
    const c = Math.cos(rad(by.angle));
    const s = Math.sin(rad(by.angle));
    const o = by.origin;
    const steps = [
        [1, 0, 0, 1, o.x, o.y],
        [c, s, -s, c, 0, 0],
        [1, 0, tan, 1, 0, 0],
        [by.scale, 0, 0, sy, 0, 0],
        [c, -s, s, c, 0, 0],
        [1, 0, 0, 1, -o.x, -o.y]
    ];
    const m = Array.reduce(steps, ID, (p, q) => times(p, q));
    return {
        ...scene,
        marks: Array.map(scene.marks, (k) => (picks(k, ids) ? { ...k, transform: times(m, k.transform ?? ID) } : k))
    };
};
/** The colours a scene's defs paint with: their stops, tiles, shadows, outlines and glows. */
const coloursOf = (defs) => [
    ...Array.flatMap(Record.values(defs.fills ?? {}), (f) => f._tag === "Pattern"
        ? f.background === undefined ? [f.color] : [f.color, f.background]
        : Array.map(f.stops, (s) => s.color)),
    ...Array.flatMap(Record.values(defs.effects ?? {}), (e) => e._tag === "Sticker"
        ? e.shadow === undefined ? [e.color] : [e.color, e.shadow.color]
        : e._tag === "Shadow" || e._tag === "Glow"
            ? [e.color]
            : e._tag === "Grain" && e.color !== undefined
                ? [e.color]
                : [])
];
/** Of `names`, those `look` or `own` defines (the look first), by name; none when it defines none of them. */
const named = (names, own, look) => {
    let out;
    for (const n of names) {
        const d = (look !== undefined && Record.has(look, n) ? look[n] : undefined) ??
            (own !== undefined && Record.has(own, n) ? own[n] : undefined);
        if (d !== undefined)
            (out ??= {})[n] = d;
    }
    return out;
};
/**
 * The defs a scene names, the look's over its own: the gradients and patterns its fills name, and the effects its
 * marks and groups name. None when it names none.
 */
const defsFor = (scene, look, fills, effects) => {
    const own = scene.defs;
    const theirs = look.defs;
    if (own === undefined && theirs === undefined)
        return undefined;
    // Every built-in look defines effects, and most scenes name none: those look up nothing.
    const f = own?.fills === undefined && theirs?.fills === undefined
        ? undefined
        : named(fills, own?.fills, theirs?.fills);
    const groups = scene.groups ?? [];
    const all = Array.some(groups, (g) => g.effect !== undefined)
        ? [...effects, ...Array.flatMap(groups, (g) => (g.effect === undefined ? [] : Array.ensure(g.effect)))]
        : effects;
    const e = all.length === 0 ? undefined : named(all, own?.effects, theirs?.effects);
    return f === undefined && e === undefined ? undefined : { ...(f && { fills: f }), ...(e && { effects: e }) };
};
export const repaint = (scene, look) => {
    const palette = { ...scene.palette };
    // Every colour a mark names, in order, without a pair of them made per mark (a seventh of repaint's time).
    const tokens = new Set(["canvas", "text", ...Record.keys(scene.palette)]);
    const add = (c) => c !== undefined && tokens.add(c);
    const effects = [];
    Array.forEach(scene.marks, (m) => {
        add(m.paint?.fill);
        add(m.paint?.stroke);
        if (m.paint?.effect !== undefined)
            effects.push(...Array.ensure(m.paint.effect));
    });
    const defs = defsFor(scene, look, tokens, effects);
    if (defs !== undefined)
        Array.forEach(coloursOf(defs), add);
    for (const token of tokens) {
        const swatch = Palettes.swatchOf(look, token);
        if (swatch !== undefined)
            palette[token] = swatch;
    }
    const out = { ...scene, look: look.name, palette };
    return defs === undefined && scene.defs === undefined ? out : { ...out, defs };
};
export const overlay = (scene, marks) => ({
    ...scene,
    marks: [...scene.marks, ...marks]
});
export const translate = (scene, by) => {
    const groups = scene.groups ?? [];
    const points = Record.map(scene.points, (p) => ({ x: p.x + by.x, y: p.y + by.y }));
    if (groups.length === 0)
        return { ...scene, marks: Array.map(scene.marks, (m) => move(m, by.x, by.y)), points };
    // A group's marks move with it: each outermost group is moved, and only the marks in no group are.
    const known = new Set(Array.map(groups, (g) => g.id));
    const step = [1, 0, 0, 1, by.x, by.y];
    return {
        ...scene,
        points,
        groups: Array.map(groups, (g) => g.parent !== undefined && known.has(g.parent) ? g : { ...g, transform: times(step, g.transform ?? ID) }),
        marks: Array.map(scene.marks, (m) => (m.group !== undefined && known.has(m.group) ? m : move(m, by.x, by.y)))
    };
};
export const filter = (scene, keep) => ({
    ...scene,
    marks: Array.filter(scene.marks, (m) => keep(m))
});
