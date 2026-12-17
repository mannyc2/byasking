import * as Array from "effect/Array";
import * as Equal from "effect/Equal";
import * as Hash from "effect/Hash";
import * as Inspectable from "effect/Inspectable";
import * as Number from "effect/Number";
import * as Option from "effect/Option";
import * as Predicate from "effect/Predicate";
import * as Result from "effect/Result";
import { isLayoutError, LayoutError as LayoutErrorClass } from "../../Solver.js";
import { boxed, finite } from "../scene/outline.js";
import * as Anchors from "./anchors.js";
import { fail } from "./arrange.js";
import * as Cache from "./cache.js";
import * as Emit from "./emit.js";
import { name } from "./ids.js";
import { boxIn, link, reach, walk } from "./laid.js";
import { lay } from "./layout.js";
import { fontOf } from "./leaf.js";
import { isNode, layoutChildren } from "./node.js";
import * as Names from "./refs.js";
import { route } from "./route.js";
import { settle } from "./settle.js";
import { PreparedTypeId } from "./visualTypes.js";
/**
 * Whether a node is a link (a connector, a callout) or inside one (its label, its content). The layout gives a link no
 * room and what it holds no place: each is put where its ends are as the scene is drawn, so the tree has no box for it.
 */
const inLink = (l) => {
    for (let at = l; at !== undefined; at = at.parent)
        if (at.link !== undefined)
            return true;
    return false;
};
const Proto = {
    boxOf(ref) {
        if (typeof ref !== "string" && ref.select !== undefined)
            return Option.some(ref.select(this));
        const key = typeof ref === "string" ? ref : ref.id;
        const named = Names.find(this.index, "", key);
        const l = named === undefined ? Names.find(this.index, "", `#${key}`) : named;
        // No box for a link's name rather than an empty one at its overlay's corner: the scene has where it is drawn.
        return l === undefined || l === "ambiguous" || inLink(l) ? Option.none() : Option.some(boxIn(l, undefined));
    },
    toJSON() {
        return { _id: "PreparedVisual", size: this.size, marks: this.scene.marks.length };
    },
    toString() {
        return Inspectable.toStringUnknown(this.toJSON());
    },
    [Inspectable.NodeInspectSymbol]() {
        return this.toJSON();
    },
    // Two preparations are equal when they draw the same at rest, as two scenes standing as preparations are.
    [Equal.symbol](that) {
        return isPrepared(that) && Equal.equals(this.size, that.size) && Equal.equals(this.scene, that.scene);
    },
    [Hash.symbol]() {
        return Hash.hash(this.scene);
    }
};
/** Whether a value is a prepared visual. */
export const isPrepared = (u) => Predicate.hasProperty(u, PreparedTypeId) && u[PreparedTypeId] === PreparedTypeId && Predicate.hasProperty(u, "cache");
const sealedAbove = (l) => {
    for (let p = l.parent; p !== undefined; p = p.parent)
        if (p.sealed)
            return p;
    return undefined;
};
const anchorsOf = (node) => {
    if (node._tag === "Connect")
        return [...Anchors.refsOf(node.from), ...Anchors.refsOf(node.to)];
    if (node._tag !== "Callout")
        return [];
    const a = node.options.anchor;
    return [...Anchors.refsOf(node.target), ...(a !== undefined && "_tag" in a ? Anchors.refsOf(a) : [])];
};
const LEAVES = /*#__PURE__*/ new Set(["Rect", "Ellipse", "Path", "Text", "Image", "Icon"]);
/** Each link's nodes resolved as seen from where it is, and each connector routed at rest. */
const links = (root) => {
    const indexes = new Map();
    const found = [];
    const obstacles = [];
    walk(root, (l) => {
        if (l.link !== undefined)
            found.push(l);
        if (LEAVES.has(l.leaf._tag))
            obstacles.push(boxIn(l, undefined));
    });
    for (const l of found) {
        const seal = sealedAbove(l);
        const idx = indexes.get(seal) ?? Names.index(root, l, true);
        indexes.set(seal, idx);
        const owner = `${l.node._tag === "Connect" ? "connect" : "callout"}#${l.id}`;
        l.targets = new Map(Array.map(anchorsOf(l.node), (ref) => [ref.id, Names.resolve(idx, l.prefix, ref.id, owner)]));
        if (l.node._tag !== "Connect")
            continue;
        const targets = l.targets;
        const lookup = (ref) => {
            const t = targets.get(ref.id) ?? root;
            return { box: boxIn(t, undefined), shape: Anchors.shapeOf(t) };
        };
        const ends = [Anchors.point(l.node.from, lookup, "box"), Anchors.point(l.node.to, lookup, "box")];
        const clear = Array.filter(obstacles, (b) => !Array.some(ends, (p) => Number.between(p.x, { minimum: b.x - 1, maximum: b.x + b.width + 1 }) &&
            Number.between(p.y, { minimum: b.y - 1, maximum: b.y + b.height + 1 })));
        l.route = route(l.node.from, l.node.to, l.node.options, lookup, clear);
    }
};
/** The previous preparation's cache, when there is one. */
const previousOf = (options) => {
    const p = options?.previous;
    const prepared = p === undefined ? undefined : Option.isOption(p) ? Option.getOrUndefined(p) : p;
    return isPrepared(prepared) ? prepared.cache : undefined;
};
/** A prepared visual from a settled, named and linked tree. */
const make = (root, look, cache, taken) => {
    const width = root.width;
    const height = root.height;
    const out = Object.assign(Object.create(Proto), {
        [PreparedTypeId]: PreparedTypeId,
        root,
        look,
        width,
        height,
        taken,
        size: { width, height },
        cache,
        index: Names.index(root, undefined, true),
        scene: Emit.evaluate({ root, look, width, height, taken }, {})
    });
    return out;
};
/** One Stage-1 pass: the prepared visual, or `undefined` when an async solve it needs has no answer yet. */
export const pass = (node, options, env, metrics, solves) => {
    const cache = Cache.make([env.look, metrics], previousOf(options));
    const ctx = { env, prefix: "", cache, solves };
    const c = { minW: 0, maxW: options?.width ?? Infinity, minH: 0, maxH: options?.height ?? Infinity };
    const root = lay(node, c, ctx);
    if (solves.pending.length > 0)
        return undefined;
    link(root);
    if (node._tag !== "Relations")
        settle(root, [], env, (n, k) => lay(n, k, ctx));
    // Settling moved what the root holds right of and below its origin; the scene's size now takes in all of it.
    const { x1, y1 } = reach(root);
    root.width = Number.max(root.width, x1);
    root.height = Number.max(root.height, y1);
    const taken = name(root);
    links(root);
    return make(root, env.look, cache, taken);
};
/** Stage 1 still asking for async solves after every pass it may run. */
export const stillAsking = (node) => new LayoutErrorClass({
    reason: "NotConverged",
    node: node._tag,
    dimensions: [],
    owners: [],
    detail: `custom layouts still asked for solves after ${PASSES} passes`
});
/** How far a scene reaches from the centre of its size along a unit direction, by its marks' boxes. */
export const envelopeOf = (scene, size, ux, uy) => {
    const cx = size.width / 2;
    const cy = size.height / 2;
    const corners = Array.flatMap(scene.marks, (m) => {
        const b = boxed(m);
        return finite(b)
            ? [[b.x, b.y], [b.x + b.width, b.y], [b.x, b.y + b.height], [b.x + b.width, b.y + b.height]]
            : [];
    });
    if (corners.length === 0)
        return (Math.abs(ux) * size.width + Math.abs(uy) * size.height) / 2;
    return Array.reduce(corners, -Infinity, (m, [x, y]) => Math.max(m, (x - cx) * ux + (y - cy) * uy));
};
/** The async solves a pass asked for, taken off the list. */
export const asked = (solves) => solves.pending.splice(0);
/** A pass run where a `LayoutError` it fails with is a failure; anything else it throws is a defect. */
export const attempt = (f) => Result.try({
    try: f,
    catch: (e) => {
        if (isLayoutError(e))
            return e;
        throw e;
    }
});
/** Stage 1 run with no Effect: an async custom layout fails it with `SolverFailed`. */
export const prepareSync = (node, options, env, metrics) => attempt(() => {
    const solves = { known: [], pending: [] };
    const out = pass(node, options, env, metrics, solves);
    const key = solves.pending[0]?.node.key ?? "";
    return out ??
        fail("SolverFailed", key, [], [`customLayout(${key})`], "an async customLayout needs Visual.prepare or Visual.compile");
});
/** The most passes Stage 1 runs to answer async custom layouts nested in each other. */
export const PASSES = 64;
const fontsIn = (node, look, out) => {
    if (node._tag === "Text")
        out.push(fontOf(node.options, look.metrics));
    if (node._tag === "Relations") {
        for (const r of node.relations) {
            const label = Predicate.hasProperty(r, "options") && Predicate.hasProperty(r.options, "label")
                ? r.options.label
                : undefined;
            if (isNode(label))
                fontsIn(label, look, out);
        }
    }
    for (const c of layoutChildren(node))
        fontsIn(c, look, out);
};
/** The fonts a visual measures with: its texts', and the label step frames are labelled in. */
export const fontsOf = (node, look) => {
    const out = [fontOf({}, look.metrics), fontOf({ size: "label" }, look.metrics)];
    fontsIn(node, look, out);
    return Array.dedupe(out);
};
