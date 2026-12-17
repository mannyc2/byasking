/**
 * What every gesture of the catalog's drags reads, in one pass over the model and the scene on screen: the grabbed
 * part's collection and element, its siblings the scene draws, every part's box. Also the helpers the gestures share
 * to name a state and place its guess. Moved from v1's drag (B7: the drag imports no `Part` or `Patch`). Plain.
 */
import * as Part from "@effect-diagram/doc/Part";
import * as Drag from "@effect-diagram/drag/Drag";
import * as Scene from "@effect-diagram/scene/Scene";
import * as Array from "effect/Array";
import * as Option from "effect/Option";
import * as Predicate from "effect/Predicate";
/**
 * One choice, keyed and worded as itself (so a spec reached with no target keys it the same), its target where
 * `guess` says until its state is drawn.
 */
export const fixed = (choice, guess) => Drag.fixed(choice, { key: choice.key, label: choice.label, guess });
export const center = (b) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });
export const boxSize = (b, axis) => (axis === "x" ? b.width : b.height);
export const boxMid = (b, axis) => b[axis] + boxSize(b, axis) / 2;
/** A part's name: its label, else its key. */
export const nameOf = (c, j) => {
    const e = c.elements[j];
    const v = c.info.label !== undefined && Predicate.isObject(e) ? e[c.info.label] : undefined;
    return typeof v === "string" && v !== "" ? v : (c.keys[j] ?? "");
};
/** Where a slot between two placed parts sits along `axis`: between them, `pad` past the one there is, or `fallback`. */
export const slotPos = (prev, nxt, axis, pad, fallback) => prev === undefined
    ? (nxt === undefined ? fallback : nxt.box[axis] - pad)
    : nxt === undefined
        ? prev.box[axis] + boxSize(prev.box, axis) + pad
        : (prev.box[axis] + boxSize(prev.box, axis) + nxt.box[axis]) / 2;
/** A slot in words: before the next part, after the one before it, or alone. */
export const slotWhere = (cx, prev, nxt) => nxt !== undefined
    ? `before ${nameOf(cx.own, nxt.j)}`
    : prev !== undefined
        ? `after ${nameOf(cx.own, prev.j)}`
        : "alone";
/** The id-pointer to one of the grabbed part's fields. */
export const at = (cx, field) => Part.pointer([cx.part.collection, cx.part.id, field]);
/** The grabbed point when the part's box is centred on `c`. */
export const grabAt = (cx, home, c) => cx.grab._tag === "Body"
    ? { x: c.x + (cx.grab.u - 0.5) * home.width, y: c.y + (cx.grab.v - 0.5) * home.height }
    : c;
const drawnBoxes = /*#__PURE__*/ new WeakMap();
/** Each part's main mark box, one pass per scene: every press on the scene shares it. */
const boxesOf = (scene) => {
    const known = drawnBoxes.get(scene);
    if (known !== undefined)
        return known;
    const boxes = new Map();
    for (const [p, m] of Drag.mainMarks(scene))
        boxes.set(p, Scene.bounds([m]));
    drawnBoxes.set(scene, boxes);
    return boxes;
};
/** Each key's first index: first-wins on duplicate keys, as `Part.indexOf`. */
const firstIndex = (keys) => {
    const index = new Map();
    for (let j = 0; j < keys.length; j++) {
        const k = keys[j];
        if (k !== undefined && !index.has(k))
            index.set(k, j);
    }
    return index;
};
/** The model's collections as the gestures read them, each read once. */
const collsOf = (catalog, rec) => {
    const shapes = Part.keyings(catalog);
    const cache = new Map();
    return (key) => {
        const known = cache.get(key);
        if (known !== undefined)
            return known;
        const info = Array.findFirst(catalog.collections, (c) => c.key === key);
        const shape = Array.findFirst(shapes, (c) => c.key === key);
        const elements = rec[key];
        if (Option.isNone(info) || Option.isNone(shape) || !Array.isArray(elements))
            return undefined;
        const keys = Part.keysOf(elements, shape.value);
        const c = { info: info.value, elements, keys, index: firstIndex(keys) };
        cache.set(key, c);
        return c;
    };
};
/** What the gestures read for a press on `part`; undefined where the model has no such part. */
export const contextOf = (catalog, model, scene, part, grab) => {
    const rec = Predicate.isObject(model) ? model : {};
    const coll = collsOf(catalog, rec);
    const own = coll(part.collection);
    const i = own?.index.get(part.id);
    if (own === undefined || i === undefined)
        return undefined;
    const boxes = boxesOf(scene);
    const e = own.elements[i];
    const element = Predicate.isObject(e) ? e : {};
    const parentField = Option.map(Part.parentRef(catalog, part.collection), (r) => r.field);
    const parentOf = (x) => Option.isSome(parentField) && Predicate.isObject(x) ? x[parentField.value] : undefined;
    const placed = [];
    for (let j = 0; j < own.elements.length; j++) {
        const id = own.keys[j];
        const box = id === undefined ? undefined : boxes.get(Part.key({ collection: part.collection, id }));
        if (id !== undefined && box !== undefined && parentOf(own.elements[j]) === parentOf(e))
            placed.push({ j, id, box });
    }
    const home = boxes.get(Part.key(part));
    return { catalog, rec, scene, part, grab, boxes, coll, own, i, element, label: nameOf(own, i), home, placed };
};
