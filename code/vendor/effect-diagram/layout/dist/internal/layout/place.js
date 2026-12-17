/**
 * What flat engines and the composer share: rule targets as node indexes, sizes with `Size` rules, pins, `Order`
 * slots, cycle-free `groupTree`, `dirTransform`, `recallAxes`, and plain routes that honour `Port` sides.
 */
import * as Kernel from "@effect-diagram/doc/Kernel";
import * as Array from "effect/Array";
import * as Number from "effect/Number";
import { rounded, straight } from "./geom.js";
export { rounded, straight };
/** No points: the route of a line not drawn, and empty positions; never written to. */
export const NONE = /*#__PURE__*/ new Float64Array(0);
/** Plain typed-array read defaulting to 0. */
export const v = (a, i) => a[i] ?? 0;
/** `n` new empty lists, none when `n` is 0 (`Array.makeBy` makes at least one). */
export const lists = (n) => (n > 0 ? Array.makeBy(n, () => []) : []);
/** The indices `0` to `n - 1`, none when `n` is 0. */
export const indices = (n) => (n > 0 ? Array.makeBy(n, (i) => i) : []);
/** Exhaustiveness helper for `_tag` switches (zero runtime overhead, no exceptions). */
export const absurd = (x) => x;
/** Flow axis flags for a layout direction. */
export const dirTransform = (dir) => ({
    tb: dir === "TB" || dir === "BT",
    sign: dir === "TB" || dir === "LR" ? 1 : -1,
    flip: dir === "BT" || dir === "RL"
});
/** Appends `value` to `map.get(key)`, creating the bucket on first use. */
export const pushMap = (map, key, value) => {
    const list = map.get(key);
    if (list === undefined)
        map.set(key, [value]);
    else
        list.push(value);
};
/** Adds `dx` to every x and `dy` to every y of a flat array of points (`stride` 1 adds `dx` to every value). */
export const moveFlat = (a, dx, dy, stride = 2) => {
    for (let i = 0; i < a.length; i += stride) {
        a[i] = v(a, i) + dx;
        if (stride > 1)
            a[i + 1] = v(a, i + 1) + dy;
    }
};
/** A rule's target ids. The caller expanded selectors to ids already, so a selector here names only its `ids`. */
export const targetIds = (t) => ("length" in t ? t : t.ids ?? []);
/** Node index by id. */
export const indexOf = (graph) => new Map(Array.map(graph.nodes, (node, i) => [node.id, i]));
/** A rule's targets as node indexes, in the rule's order; ids that name no node are left out. */
export const members = (t, index) => {
    const out = [];
    for (const id of targetIds(t)) {
        const i = index.get(id);
        if (i !== undefined)
            out.push(i);
    }
    return out;
};
/** Puts `t`'s members in the slots they hold in `seq`, in `t`'s order (an `Order` rule over a sequence). */
export const reorder = (seq, t) => {
    const present = Array.filter(t, (x) => seq.includes(x));
    const slots = Array.map(present, (x) => seq.indexOf(x)).sort(Number.Order);
    Array.forEach(slots, (slot, i) => (seq[slot] = present[i] ?? 0));
};
/** Node order with every `Order` rule applied. */
export const ordered = (graph, index) => {
    const seq = Array.map(graph.nodes, (_, i) => i);
    for (const r of graph.rules)
        if (r._tag === "Order")
            reorder(seq, members(r.targets, index));
    return seq;
};
/** Cycle-broken group hierarchy, ancestor chains (innermost first, ending with `""`), and inherited directions. */
export const groupTree = (graph, nodeIx) => {
    const groupIx = new Map(Array.map(graph.groups, (g, i) => [g.id, i]));
    const parentOf = new Map();
    for (const g of graph.groups) {
        if (g.parent !== undefined && groupIx.has(g.parent) && g.parent !== g.id)
            parentOf.set(g.id, g.parent);
    }
    for (const g of graph.groups) {
        const seen = new Set([g.id]);
        for (let at = parentOf.get(g.id); at !== undefined; at = parentOf.get(at)) {
            if (seen.has(at)) {
                parentOf.delete(g.id);
                break;
            }
            seen.add(at);
        }
    }
    const groupRules = new Map();
    for (const r of graph.rules)
        if (r._tag === "Group")
            groupRules.set(r.group, r);
    const containerOf = (id) => {
        const ni = nodeIx.get(id);
        if (ni === undefined)
            return parentOf.get(id) ?? "";
        const g = graph.nodes[ni]?.group;
        return g !== undefined && groupIx.has(g) ? g : "";
    };
    const chains = new Map();
    const chainOf = (id) => {
        const cached = chains.get(id);
        if (cached !== undefined)
            return cached;
        const out = [];
        chains.set(id, out);
        for (let c = containerOf(id); out.length <= graph.groups.length + 1; c = parentOf.get(c) ?? "") {
            out.push(c);
            if (c === "")
                break;
        }
        return out;
    };
    const directionOf = (g) => g === "" ? graph.direction : groupRules.get(g)?.direction ?? directionOf(parentOf.get(g) ?? "");
    return { groupIx, parentOf, groupRules, containerOf, chainOf, directionOf };
};
/** Propagates known coordinate seeds to unknown nodes over undirected index pairs via neighbor averaging. */
export const recallAxes = (n, pairs, known, axes, rounds = 2) => {
    const sums = Array.map(axes, () => new Float64Array(n));
    const count = new Int32Array(n);
    const add = (u, o) => {
        if (globalThis.Number.isNaN(axes[0]?.[o] ?? NaN))
            return;
        for (let a = 0; a < axes.length; a++) {
            const sa = sums[a];
            if (sa !== undefined)
                sa[u] = v(sa, u) + v(axes[a] ?? NONE, o);
        }
        count[u] = v(count, u) + 1;
    };
    for (let pass = 0; pass < rounds; pass++) {
        for (const sa of sums)
            sa.fill(0);
        count.fill(0);
        for (const [a, b] of pairs) {
            add(a, b);
            add(b, a);
        }
        for (let u = 0; u < n; u++) {
            const k = v(count, u);
            if (known(u) || k === 0)
                continue;
            for (let a = 0; a < axes.length; a++) {
                const ax = axes[a];
                if (ax !== undefined)
                    ax[u] = v(sums[a] ?? NONE, u) / k;
            }
        }
    }
};
const MOST = 2 ** 16;
/** Clamps a size into SVG-safe `0..65,536` px. */
// pattern-exception: PAT-04 — every node's width and height, in every layout (bench: corpus draw 1.110 with effect/Number on this and the other per-call paths, 0.977 native, A/A 1.004)
// oxlint-disable-next-line effecttsgo/prefer-effect-number
export const clampSize = (n) => (globalThis.Number.isFinite(n) ? Math.min(MOST, Math.max(0, n)) : 0);
const finite = (n) => n !== undefined && globalThis.Number.isFinite(n);
/**
 * A part's size after one `Size` rule: the one precedence the engines and `Track.solve` share. `width` sets the width,
 * then `minWidth` raises it to at least that; `height` sets the height, and only a rule without one makes it from the
 * width by `aspect` (width over height, above 0): an explicit height wins over an aspect. Rules apply in turn, so a
 * later rule wins over an earlier one; a value that is not finite is as absent; each size is kept within 0..65,536 px.
 */
export const resize = (rule, size) => {
    const set = finite(rule.width) ? clampSize(rule.width) : size.width;
    const width = finite(rule.minWidth) ? clampSize(Math.max(set, rule.minWidth)) : set;
    const byAspect = finite(rule.aspect) && rule.aspect > 0 ? clampSize(width / rule.aspect) : size.height;
    return { width, height: finite(rule.height) ? clampSize(rule.height) : byAspect };
};
/** Each node's size with `Size` rules applied in turn (`resize`), each kept within 0..65,536 px. */
export const sizes = (graph, index) => {
    const w = Float64Array.from(graph.nodes, (node) => node.width);
    const h = Float64Array.from(graph.nodes, (node) => node.height);
    for (const r of graph.rules) {
        if (r._tag !== "Size")
            continue;
        for (const i of members(r.targets, index)) {
            const size = resize(r, { width: v(w, i), height: v(h, i) });
            w[i] = size.width;
            h[i] = size.height;
        }
    }
    return { w, h };
};
/** Each part's pin, the last rule winning. */
export const pinsOf = (graph) => {
    const out = new Map();
    for (const r of graph.rules)
        if (r._tag === "Pin")
            out.set(r.part, r);
    return out;
};
/** The middle of the side of a box that faces `(tx, ty)`, and the way out of it. */
export const facing = (cx, cy, w, h, tx, ty) => {
    const dx = tx - cx;
    const dy = ty - cy;
    if (Math.abs(dx) * h > Math.abs(dy) * w)
        return dx > 0 ? [cx + w / 2, cy, 1, 0] : [cx - w / 2, cy, -1, 0];
    return dy > 0 ? [cx, cy + h / 2, 0, 1] : [cx, cy - h / 2, 0, -1];
};
/** A curve from end to end, leaving and entering square to their sides. */
export const link = (a, b) => {
    const r = Math.max(12, Math.hypot(b[0] - a[0], b[1] - a[1]) / 3);
    return Float64Array.of(a[0], a[1], a[0] + a[2] * r, a[1] + a[3] * r, b[0] + b[2] * r, b[1] + b[3] * r, b[0], b[1]);
};
const FLOW = { TB: [0, 1], BT: [0, -1], LR: [1, 0], RL: [-1, 0] };
const FIXED_SIDE = {
    top: [0, -1],
    bottom: [0, 1],
    left: [-1, 0],
    right: [1, 0]
};
/** A port side as a unit vector: flow-relative sides turn with the direction, fixed sides do not. */
export const sideVector = (side, dir) => {
    const fixed = FIXED_SIDE[side];
    if (fixed !== undefined)
        return fixed;
    const [fx, fy] = FLOW[dir];
    if (side === "after")
        return [fx, fy];
    if (side === "before")
        return [-fx, -fy];
    const s = side === "start" ? -1 : 1;
    return fy !== 0 ? [s, 0] : [0, s];
};
/** Where a line end leaves a box: its `Port` side when asked, else the side facing `(ox, oy)`. */
export const portEnd = (cx, cy, w, h, ox, oy, side, dir) => {
    if (side === undefined)
        return facing(cx, cy, w, h, ox, oy);
    const [vx, vy] = sideVector(side, dir);
    return [cx + (vx * w) / 2, cy + (vy * h) / 2, vx, vy];
};
/** Each line end's side from `Port` rules, keyed `line \0 from|to`. */
export const portSides = (graph) => {
    const out = new Map();
    for (const r of graph.rules) {
        if (r._tag !== "Port")
            continue;
        for (const id of targetIds(r.lines)) {
            if (r.end !== "to")
                out.set(`${id}\u0000from`, r.side);
            if (r.end !== "from")
                out.set(`${id}\u0000to`, r.side);
        }
    }
    return out;
};
const loop = (cx, cy, w, h) => {
    const r = Math.max(14, h / 2);
    const x = cx + w / 2;
    return Float64Array.of(x, cy - h / 4, x + r, cy - h / 4 - r / 2, x + r, cy + h / 4 + r / 2, x, cy + h / 4);
};
/** Curves between placed boxes, leaving by the facing sides or the ports asked for. */
export const routeAll = (graph, index, x, y, w, h, keep = () => true, dirOf = () => graph.direction) => {
    const sides = portSides(graph);
    return Array.map(graph.edges, (e, k) => {
        const a = index.get(e.from);
        const b = index.get(e.to);
        if (a === undefined || b === undefined || !keep(k))
            return NONE;
        const ax = v(x, a);
        const ay = v(y, a);
        const aw = v(w, a);
        const ah = v(h, a);
        if (a === b)
            return loop(ax, ay, aw, ah);
        const bx = v(x, b);
        const by = v(y, b);
        const bw = v(w, b);
        const bh = v(h, b);
        return link(portEnd(ax, ay, aw, ah, bx, by, sides.get(`${e.id}\u0000from`), dirOf(a)), portEnd(bx, by, bw, bh, ax, ay, sides.get(`${e.id}\u0000to`), dirOf(b)));
    });
};
/** The placement with every line an engine left unrouted given a curve between facing sides (or its ports). */
export const withRoutes = (graph, placed) => {
    if (Array.every(graph.edges, (_, k) => (placed.routes[k]?.length ?? 0) >= 4))
        return placed;
    const index = indexOf(graph);
    const { h, w } = sizes(graph, index);
    const fill = routeAll(graph, index, placed.x, placed.y, w, h);
    return {
        ...placed,
        routes: Array.map(graph.edges, (_, k) => ((placed.routes[k]?.length ?? 0) >= 4 ? placed.routes[k] ?? NONE : fill[k] ?? NONE))
    };
};
/** `Align` rules a placement misses: its parts' centres, or their starts or ends (`at`), apart. */
export const misaligned = (graph, index, x, y, size) => {
    const out = [];
    for (const r of graph.rules) {
        if (r._tag !== "Align")
            continue;
        const [at, ext] = r.axis === "x" ? [x, size.w] : [y, size.h];
        const side = r.at === "start" ? -0.5 : r.at === "end" ? 0.5 : 0;
        let lo = Infinity;
        let hi = -Infinity;
        for (const i of members(r.targets, index)) {
            const p = v(at, i) + side * v(ext, i);
            lo = Math.min(lo, p);
            hi = Math.max(hi, p);
        }
        if (hi - lo > 0.5)
            out.push(r);
    }
    return out;
};
/** A flat engine's placement from its centres: the extent, and routes between the boxes. */
export const finishPlaced = (graph, index, x, y, size, unmet) => {
    let width = 0;
    let height = 0;
    for (let i = 0; i < x.length; i++) {
        width = Math.max(width, v(x, i) + v(size.w, i) / 2);
        height = Math.max(height, v(y, i) + v(size.h, i) / 2);
    }
    return { width, height, x, y, routes: routeAll(graph, index, x, y, size.w, size.h), groups: NONE, unmet };
};
/** An engine that places in one step. */
export const once = (graph, place) => Kernel.make({
    init: () => undefined,
    step: () => ({ units: graph.nodes.length + graph.edges.length + 1, done: place() })
});
/** Adjacency lists by node index, skipping self loops; undirected by default. */
export const adjOf = (graph, index, undirected = true) => {
    const adj = lists(graph.nodes.length);
    for (const e of graph.edges) {
        const a = index.get(e.from);
        const b = index.get(e.to);
        if (a === undefined || b === undefined || a === b)
            continue;
        adj[a]?.push(b);
        if (undirected)
            adj[b]?.push(a);
    }
    return adj;
};
/** Shifts centres `p` (with extents `ext`) so the least edge sits at 0; returns the resulting span. */
export const shiftToOrigin = (p, ext) => {
    let lo = Infinity;
    let hi = 0;
    for (let i = 0; i < p.length; i++)
        lo = Math.min(lo, v(p, i) - v(ext, i) / 2);
    if (!globalThis.Number.isFinite(lo))
        return 0;
    for (let i = 0; i < p.length; i++) {
        p[i] = v(p, i) - lo;
        hi = Math.max(hi, v(p, i) + v(ext, i) / 2);
    }
    return hi;
};
/** Nothing to place: no positions, an empty route per line. */
export const empty = (graph) => ({
    width: 0,
    height: 0,
    x: NONE,
    y: NONE,
    routes: Array.map(graph.edges, () => NONE),
    groups: NONE,
    unmet: []
});
