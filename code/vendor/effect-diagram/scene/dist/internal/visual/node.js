/**
 * The nodes a visual is built of. Every node is an object on one prototype that makes it pipeable, inspectable and
 * comparable by structure (`Equal`, `Hash`): Stage 1's cache checks a hit with `Equal.equals`. A closure a node holds
 * (a bulk encoder, a custom solve) is stood for by its `(key, version)` pair, as the public contract says.
 *
 * Structure, not identity: two visuals built alike are `Equal` and hash alike, so the cache finds a subtree a new tree
 * shares with the last one, and checks the hit with `Equal.equals` (a 31-bit hash collides too often at scale to be
 * trusted alone); an inline closure is a new object on every render, and the pair is the author's promise that it does
 * the same thing. Refs and relations compare by their fields the same way. The hash of a node is kept per node (a pure
 * memo). Layout, not paint (`sameLayout`): two trees alike but for their paint's values lay out alike, so one laid out
 * once draws the other by repainting it (`emit.ts`'s `repaint`).
 */
import * as Array from "effect/Array";
import * as Equal from "effect/Equal";
import * as Hash from "effect/Hash";
import * as Inspectable from "effect/Inspectable";
import { pipeArguments } from "effect/Pipeable";
import * as Predicate from "effect/Predicate";
import { TypeId } from "./visualTypes.js";
/** A node's own fields, as it was built: everything but the brand. */
const fieldsOf = (node) => {
    const out = {};
    for (const [key, value] of entries(node)) {
        if (key !== TypeId && key !== "_mode")
            out[key] = Predicate.isFunction(value) ? "<function>" : value;
    }
    return out;
};
const json = (node) => ({ _id: "Visual", ...fieldsOf(node) });
const Proto = {
    pipe() {
        // oxlint-disable-next-line prefer-rest-params -- Effect's pipeArguments reads the arguments object
        return pipeArguments(this, arguments);
    },
    toJSON() {
        return json(this);
    },
    toString() {
        return Inspectable.toStringUnknown(json(this));
    },
    [Inspectable.NodeInspectSymbol]() {
        return json(this);
    },
    [Equal.symbol](that) {
        return isNode(that) && nodeEquals(this, that);
    },
    [Hash.symbol]() {
        return nodeHash(this);
    }
};
/** Whether a value is a node (any visual). */
export const isNode = (u) => Predicate.hasProperty(u, TypeId) && u[TypeId] === TypeId;
/** A node of a kind, with its fields. */
export const make = (fields) => Object.assign(Object.create(Proto), { [TypeId]: TypeId, names: [], ...fields });
/** A node with some of its common fields changed. */
export const update = (node, change) => Object.assign(Object.create(Proto), node, change);
/** Nothing: what a value that is not a visual draws. */
const nothing = /*#__PURE__*/ make({ _tag: "Empty", _mode: "sync" });
/** The node behind a public visual (every visual this module makes is one). */
export const nodeOf = (visual) => (isNode(visual) ? visual : nothing);
export function visualOf(node) {
    return node;
}
/**
 * A node's child nodes in the order layout lays them, and so numbers them (`ids.ts`): a backdrop before what it is
 * behind. The one order every walk of a tree takes (`emit.ts`'s repaint zips a laid tree with a node's by it); what
 * layout adds of its own (a custom layout's routes, a surround's frames) is no child of the node.
 */
export const layoutChildren = (n) => {
    switch (n._tag) {
        case "Row":
        case "Column":
        case "Grid":
        case "ZStack":
        case "Canvas":
            return n.children;
        case "Custom":
            return Array.map(n.children, (c) => nodeOf(c.visual));
        case "Connect":
            return n.label === undefined ? [] : [n.label];
        case "Callout":
            return [n.content];
        case "Pad":
        case "Relations":
        case "Qualify":
        case "Local":
            return [n.child];
        case "Backdrop":
            return [n.backdrop, n.child];
        case "Overlay":
            return [n.child, ...n.overlays];
        case "Beside":
            return [n.self, n.that];
        default:
            return [];
    }
};
/** The mode of nodes together: async when any is. */
export const modeOf = (nodes) => Array.some(nodes, (n) => n._mode === "async") ? "async" : "sync";
const BRANDS = /*#__PURE__*/ new Set(["~effect-diagram/scene/Visual", "_mode"]);
/** An object's own string-keyed fields, in order (a node's are all its own and enumerable). */
export const entries = (o) => Array.map(Array.filter(Reflect.ownKeys(o), Predicate.isString), (key) => [key, Reflect.get(o, key)]);
/** The fields compared: own enumerable ones, but the brand; closures only where no `(key, version)` stands for them. */
const fields = (o) => {
    const keyed = Predicate.hasProperty(o, "key") && Predicate.hasProperty(o, "version");
    return Array.filter(entries(o), ([key, value]) => !BRANDS.has(key) && !(keyed && Predicate.isFunction(value)));
};
/** Whether two objects of one prototype have equal fields, closures aside where a key and version stand for them. */
export const sameFields = (a, b) => {
    if (a === b)
        return true;
    const x = fields(a);
    const y = fields(b);
    if (x.length !== y.length)
        return false;
    const other = new Map(y);
    return Array.every(x, ([key, value]) => other.has(key) && Equal.equals(value, other.get(key)));
};
/**
 * A hash of an object's fields, consistent with `sameFields`: each field's key and value hashed together, the fields
 * mixed by xor, so the order they were added in (a modifier before or after another) does not count, as it does not
 * for `sameFields`.
 */
export const fieldsHash = (o) => {
    let mixed = 0;
    for (const [key, value] of fields(o))
        mixed ^= Hash.combine(Hash.string(key), Hash.hash(value));
    return Hash.optimize(Hash.combine(Hash.string(o.constructor === Object ? "object" : "node"), mixed));
};
// A pure memo: a node is immutable, so its hash never changes; with or without it the hash is the same.
const hashes = /*#__PURE__*/ new WeakMap();
/** Two nodes of one kind with equal fields. */
export const nodeEquals = (a, b) => a === b || (Predicate.hasProperty(a, "_tag") && Predicate.hasProperty(b, "_tag") && a._tag === b._tag &&
    nodeHash(a) === nodeHash(b) && sameFields(a, b));
/** A node's structural hash. */
export const nodeHash = (node) => {
    const known = hashes.get(node);
    if (known !== undefined)
        return known;
    const h = fieldsHash(node);
    hashes.set(node, h);
    return h;
};
// ── Layout, not paint ────────────────────────────────────────────────────────
/**
 * Keys of a node's options, and a node's own `opacity`, that only paint: a change to one moves nothing. A stroke's
 * width is not one: a line's arrowheads are sized by it, and its outline cut back to them.
 */
const PAINT = /*#__PURE__*/ new Set(["fill", "stroke", "dash", "dashOffset", "opacity", "color"]);
const isVisualNode = (u) => Predicate.hasProperty(u, TypeId) && u[TypeId] === TypeId && Predicate.hasProperty(u, "_tag");
/** An object's own fields that hold something, in order. */
const given = (o) => Array.filter(entries(o), ([, value]) => value !== undefined);
/**
 * The fields of a node layout reads: all but the brand, closures among them (compared by reference: a solve or an
 * encoder swapped is a new layout, whatever `(key, version)` says), and a bulk leaf's marks, which its data and
 * encoder make.
 */
const layoutFields = (n) => Array.filter(given(n), ([key]) => !BRANDS.has(key) && !(n._tag === "Marks" && key === "marks"));
/** Two sets of fields with the same keys, each pair alike as `alike` says. */
const sameKeys = (x, y, alike) => {
    if (x.length !== y.length)
        return false;
    const other = new Map(y);
    return Array.every(x, ([key, value]) => other.has(key) && alike(key, value, other.get(key)));
};
/** Two values alike for layout: nodes as `sameLayout` says, lists item by item, anything else by `Equal`. */
const alike = (x, y) => {
    if (isVisualNode(x) && isVisualNode(y))
        return sameLayout(x, y);
    if (Array.isArray(x) && Array.isArray(y))
        return x.length === y.length && Array.every(x, (v, i) => alike(v, y[i]));
    return Equal.equals(x, y);
};
/** Options alike but for their paint's values: the same paint given, everything else equal. */
const paintAside = (x, y) => Predicate.isObject(x) && Predicate.isObject(y)
    ? sameKeys(given(x), given(y), (key, a, b) => PAINT.has(key) || alike(a, b))
    : Equal.equals(x, y);
/** A custom layout's children alike: the same ids, their visuals alike. */
const sameChildren = (x, y) => Array.isArray(x) && Array.isArray(y) && x.length === y.length &&
    Array.every(x, (c, i) => {
        const d = y[i];
        return Predicate.hasProperty(c, "id") && Predicate.hasProperty(d, "id") && c.id === d.id &&
            Predicate.hasProperty(c, "visual") && Predicate.hasProperty(d, "visual") && alike(c.visual, d.visual);
    });
/**
 * Whether two nodes lay out alike: of one kind, with the same fields, equal but for paint's values (in their options,
 * and their own opacity), which they give alike (a paint taken away, or an opacity given that makes a node a group,
 * is no paint-only change). A scene brought in, a bulk leaf's data, a relation and a ref compare whole; a closure by
 * reference.
 */
export const sameLayout = (a, b) => {
    if (a === b)
        return true;
    if (!isVisualNode(a) || !isVisualNode(b) || a._tag !== b._tag)
        return false;
    const custom = a._tag === "Custom";
    return sameKeys(layoutFields(a), layoutFields(b), (key, x, y) => {
        if (key === "opacity")
            return true;
        if (key === "options")
            return paintAside(x, y);
        return custom && key === "children" ? sameChildren(x, y) : alike(x, y);
    });
};
