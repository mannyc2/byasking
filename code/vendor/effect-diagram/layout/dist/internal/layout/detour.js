/**
 * Cross-group rerouting, obstacle-avoiding bracket detours, lane labels, group boxing, and end snapping. Plain.
 *
 * A bracket detour leaves one box from a side, runs along a lane across the flow clear of the parts in its way, and
 * enters the other box from the same side: three straight legs, corners rounded. `tb` (from `P.dirTransform`) says
 * the lane is vertical: its place is an x, and the legs leave and enter at a y.
 */
import * as Array from "effect/Array";
import * as Number from "effect/Number";
import * as G from "./geom.js";
import * as P from "./place.js";
const scanOut = (center, maxDist, ok) => {
    if (ok(center))
        return center;
    for (let d = 4; d <= maxDist; d += 4) {
        if (ok(center + d))
            return center + d;
        if (ok(center - d))
            return center - d;
    }
    return undefined;
};
export const growGraph = (b, nodes, x, y, routes) => {
    for (let i = 0; i < nodes.length; i++) {
        const nd = nodes[i];
        if (nd !== undefined)
            G.growBox(b, P.v(x, i), P.v(y, i), nd.width, nd.height);
    }
    for (const r of routes)
        G.growPts(b, r);
};
export const boxOf = (k, out, id) => {
    const ni = k.nodeIx.get(id);
    const node = k.graph.nodes[ni ?? -1];
    if (ni !== undefined && node !== undefined)
        return [P.v(out.X, ni), P.v(out.Y, ni), node.width, node.height];
    const gi = k.groupIx.get(id) ?? -1;
    const w = P.v(out.G, gi * 4 + 2);
    const h = P.v(out.G, gi * 4 + 3);
    return gi < 0 || w === 0 ? undefined : [P.v(out.G, gi * 4) + w / 2, P.v(out.G, gi * 4 + 1) + h / 2, w, h];
};
const boxAt = (w, h, x, y) => [x - w / 2, y - h / 2, x + w / 2, y + h / 2];
const indexBoxes = (k, out) => {
    const boxes = [];
    const meta = [];
    const add = (b, id, kind) => (boxes.push(b), meta.push([id, kind]));
    Array.forEach(k.graph.nodes, (nd, i) => add(boxAt(nd.width, nd.height, P.v(out.X, i), P.v(out.Y, i)), nd.id, 0));
    Array.forEach(k.graph.groups, (g, i) => {
        const w = P.v(out.G, i * 4 + 2);
        if (w <= 0)
            return;
        const x = P.v(out.G, i * 4);
        const y = P.v(out.G, i * 4 + 1);
        const p = g.padding;
        add([x, y, x + w, y + P.v(out.G, i * 4 + 3)], g.id, 1);
        if (g.label)
            add([x + p - 4, y + p - 2, x + p + g.label.width + 6, y + p + g.label.height + 2], g.id, 2);
    });
    return { boxes, meta, grid: G.spatialGrid(boxes) };
};
const obstaclesFor = (k, ix, a, b, groups) => {
    const ca = k.chainOf(a);
    const cb = k.chainOf(b);
    const holds = (id) => id === a || id === b || ca.includes(id) || cb.includes(id);
    const boxIf = (i) => {
        const m = ix.meta[i];
        if (m === undefined)
            return undefined;
        const skip = m[1] === 0 ? m[0] === a || m[0] === b : m[1] === 1 ? !groups || holds(m[0]) : !holds(m[0]);
        return skip ? undefined : ix.boxes[i];
    };
    return {
        small: ix.boxes.length <= 48 ? Infinity : 9 * ix.grid.cell * ix.grid.cell,
        rect: (x0, y0, x1, y1) => {
            const found = [];
            ix.grid.some(x0, y0, x1, y1, (i) => {
                const bx = boxIf(i);
                if (bx !== undefined && G.overlaps(bx, x0, y0, x1, y1))
                    found.push(bx);
                return false;
            });
            return found;
        },
        point: (x, y) => ix.grid.some(x, y, x, y, (i) => {
            const bx = boxIf(i);
            return bx !== undefined && G.overlaps(bx, x, y, x, y);
        })
    };
};
const throughBoxes = (route, query) => {
    const b = [Infinity, Infinity, -Infinity, -Infinity];
    G.growPts(b, route);
    const near = (b[2] - b[0]) * (b[3] - b[1]) <= query.small ? query.rect(b[0], b[1], b[2], b[3]) : undefined;
    if (near !== undefined && near.length === 0)
        return false;
    const blocked = (x, y) => near === undefined ? query.point(x, y) : Array.some(near, (o) => G.overlaps(o, x, y, x, y));
    for (let i = 2; i + 5 < route.length; i += 6) {
        for (let step = 1; step < 24; step++) {
            if (blocked(G.bezier(route, i, step / 24, 0), G.bezier(route, i, step / 24, 1)))
                return true;
        }
    }
    return false;
};
/** Obstacles in the rectangle from `across0` to `across1` across the flow and `along0` to `along1` along it. */
const uvRect = (query, tb, across0, across1, along0, along1) => {
    const acrossLo = Math.min(across0, across1);
    const acrossHi = Math.max(across0, across1);
    const alongLo = Math.min(along0, along1);
    const alongHi = Math.max(along0, along1);
    return tb ? query.rect(acrossLo, alongLo, acrossHi, alongHi) : query.rect(alongLo, acrossLo, alongHi, acrossHi);
};
/**
 * Where along a box's side a leg from it (at `from` across the flow) to the lane at `lane` runs clear: its middle, or
 * the nearest place within 35% of the side's length either way; none when every one is blocked.
 */
const clearLeg = (box, tb, query, from, lane) => {
    const length = tb ? box[3] : box[2];
    const middle = tb ? box[1] : box[0];
    const lo = Math.min(from, lane);
    const hi = Math.max(from, lane);
    const near = uvRect(query, tb, lo, hi, middle - length * 0.35 - 1, middle + length * 0.35 + 1);
    return scanOut(middle, length * 0.35, (at) => !Array.some(near, (o) => (tb ? G.overlaps(o, lo, at, hi, at) : G.overlaps(o, at, lo, at, hi))));
};
/**
 * The bracket detour round `side` (-1 or 1) of boxes `a` and `b`: its lane starts a `gap` past the outer of their
 * sides and moves out past each obstacle on it, until both legs and the lane run clear (and `past`, when given, keeps
 * it where it is), at most 24 tries; none when a leg finds no clear place, or the lane ends below `min`.
 */
const bracketSide = (a, b, tb, side, query, gap, min, past) => {
    const start = tb ? a[0] + (side * a[2]) / 2 : a[1] + (side * a[3]) / 2;
    const end = tb ? b[0] + (side * b[2]) / 2 : b[1] + (side * b[3]) / 2;
    let lane = side < 0 ? Math.min(start, end) - gap : Math.max(start, end) + gap;
    let leaveAt = tb ? a[1] : a[0];
    let enterAt = tb ? b[1] : b[0];
    let clear = false;
    for (let tries = 0; tries < 24 && !clear; tries++) {
        const leave = clearLeg(a, tb, query, start, lane);
        const enter = clearLeg(b, tb, query, end, lane);
        if (leave === undefined || enter === undefined)
            return undefined;
        leaveAt = leave;
        enterAt = enter;
        const lo = Math.min(leaveAt, enterAt);
        const hi = Math.max(leaveAt, enterAt);
        const hit = uvRect(query, tb, lane, lane, lo, hi);
        clear = hit.length === 0;
        for (const box of hit) {
            lane = side < 0
                ? Math.min(lane, (tb ? box[0] : box[1]) - gap)
                : Math.max(lane, (tb ? box[2] : box[3]) + gap);
        }
        const free = clear && past !== undefined ? past(tb, side, lane, lo, hi) : lane;
        if (free !== lane) {
            lane = free;
            clear = false;
        }
    }
    return clear && lane >= min
        ? {
            blocks: query,
            tb,
            side,
            lane,
            start,
            end,
            leaveAt,
            enterAt,
            cost: Math.abs(lane - start) + Math.abs(lane - end)
        }
        : undefined;
};
/** The cheaper of the bracket detours round either side of two boxes (the near side on a tie), or none. */
const bracket = (a, b, dir, query, gap, min = -Infinity, past) => {
    const { tb } = P.dirTransform(dir);
    const near = bracketSide(a, b, tb, -1, query, gap, min, past);
    const far = bracketSide(a, b, tb, 1, query, gap, min, past);
    return near === undefined || (far !== undefined && far.cost < near.cost) ? far : near;
};
/** Whether a detour's three legs all run clear. */
const clearDetour = (d) => uvRect(d.blocks, d.tb, d.start, d.lane, d.leaveAt, d.leaveAt).length === 0 &&
    uvRect(d.blocks, d.tb, d.lane, d.lane, d.leaveAt, d.enterAt).length === 0 &&
    uvRect(d.blocks, d.tb, d.lane, d.end, d.enterAt, d.enterAt).length === 0;
/**
 * Spreads the legs that share a box's side apart, up to 16 px each, in the order their lanes nest (outer lanes
 * outward): shifted together to the nearest place where every detour stays clear, or left as they were.
 */
const spreadLegs = (legs) => {
    const at = (l) => (l.atStart ? l.detour.leaveAt : l.detour.enterAt);
    const runs = (l) => Number.sign((l.atStart ? l.detour.enterAt : l.detour.leaveAt) - at(l)) || 1;
    const depth = (l) => Math.abs(l.detour.lane - (l.atStart ? l.detour.start : l.detour.end));
    const order = [...legs].sort((p, q) => runs(p) - runs(q) || (runs(p) < 0 ? depth(p) - depth(q) : depth(q) - depth(p)));
    const n = order.length;
    const length = legs[0]?.length ?? 0;
    const step = Math.min(16, (length * 0.6) / Math.max(1, n - 1));
    const centre = legs[0] ? at(legs[0]) : 0;
    const set = (l, value) => {
        if (l.atStart)
            l.detour.leaveAt = value;
        else
            l.detour.enterAt = value;
    };
    const before = Array.map(order, at);
    const found = scanOut(0, Math.max(0, length * 0.35 - ((n - 1) / 2) * step), (shift) => {
        Array.forEach(order, (l, i) => set(l, centre + shift + (i - (n - 1) / 2) * step));
        return Array.every(order, (l) => clearDetour(l.detour));
    });
    if (found === undefined)
        Array.forEach(order, (l, i) => set(l, before[i] ?? 0));
};
/** A line's label centre, written into the labels. */
const setLabel = (out, i, x, y) => {
    out.labels[i * 2] = x;
    out.labels[i * 2 + 1] = y;
};
/** Each detour laid as its rounded route, its legs spread first, and a label it has at the middle of its lane. */
const lay = (out, detours, legsAt) => {
    for (const legs of legsAt.values())
        if (legs.length > 1)
            spreadLegs(legs);
    for (const { d, i } of detours) {
        const pt = (across, along) => (d.tb ? [across, along] : [along, across]);
        out.routes[i] = G.rounded([pt(d.start, d.leaveAt), pt(d.lane, d.leaveAt), pt(d.lane, d.enterAt), pt(d.end, d.enterAt)], 12);
        if (globalThis.Number.isNaN(out.labels[i * 2] ?? NaN))
            continue;
        const mid = (d.leaveAt + d.enterAt) / 2;
        if (d.tb)
            setLabel(out, i, d.lane, mid);
        else
            setLabel(out, i, mid, d.lane);
    }
};
const sideEnd = (bx, s, tb) => tb ? [bx[0], bx[1] + (s * bx[3]) / 2, 0, s] : [bx[0] + (s * bx[2]) / 2, bx[1], s, 0];
const addLeg = (legsAt, key, detour, atStart, box) => P.pushMap(legsAt, key, { detour, atStart, length: detour.tb ? box[3] : box[2] });
export const boxesAround = (k, out) => {
    const parts = [...Array.map(k.graph.nodes, (n) => n.id), ...Array.map(k.graph.groups, (g) => g.id)];
    for (const g of [...k.graph.groups].sort((a, b) => k.chainOf(b.id).length - k.chainOf(a.id).length)) {
        const gi = k.groupIx.get(g.id) ?? 0;
        if (P.v(out.G, gi * 4 + 2) > 0)
            continue;
        const ext = [Infinity, Infinity, -Infinity, -Infinity];
        for (const id of parts) {
            const b = k.chainOf(id).includes(g.id) ? boxOf(k, out, id) : undefined;
            if (b !== undefined)
                G.growBox(ext, b[0], b[1], b[2], b[3]);
        }
        if (ext[0] === Infinity)
            continue;
        const lh = g.label === undefined ? 0 : g.label.height + 4;
        const p = g.padding;
        const w = Math.max(ext[2] - ext[0], g.label?.width ?? 0) + 2 * p;
        out.G.set([ext[0] - p, ext[1] - p - lh, w, ext[3] - ext[1] + 2 * p + lh], gi * 4);
    }
};
export const reroute = (k, out) => {
    let ix;
    const detours = [];
    const legsAt = new Map();
    Array.forEach(k.graph.edges, (e, i) => {
        const lv = k.levelOfEdge[i];
        if (lv === undefined || (out.routes[i]?.length ?? 0) < 8)
            return;
        if (k.repAt(e.from, lv) === e.from && k.repAt(e.to, lv) === e.to)
            return;
        const a = boxOf(k, out, e.from);
        const b = boxOf(k, out, e.to);
        if (a === undefined || b === undefined)
            return;
        const dir = k.directionOf(lv);
        const { sign, tb } = P.dirTransform(dir);
        const down = (tb ? b[1] : b[0]) * sign - (tb ? b[3] : b[2]) / 2 >= (tb ? a[1] : a[0]) * sign + (tb ? a[3] : a[2]) / 2;
        const r = P.link(down ? sideEnd(a, sign, tb) : P.facing(a[0], a[1], a[2], a[3], b[0], b[1]), down ? sideEnd(b, -sign, tb) : P.facing(b[0], b[1], b[2], b[3], a[0], a[1]));
        ix ??= indexBoxes(k, out);
        const d = throughBoxes(r, obstaclesFor(k, ix, e.from, e.to, false))
            ? bracket(a, b, dir, obstaclesFor(k, ix, e.from, e.to, true), k.edgeGap)
            : undefined;
        if (d === undefined) {
            out.routes[i] = r;
            if (!globalThis.Number.isNaN(out.labels[i * 2] ?? NaN)) {
                out.labels[i * 2] = G.cubicMid(r, 0);
                out.labels[i * 2 + 1] = G.cubicMid(r, 1);
            }
            return;
        }
        detours.push({ i, d });
        addLeg(legsAt, `${e.from}\u0000${d.side}`, d, true, a);
        addLeg(legsAt, `${e.to}\u0000${d.side}`, d, false, b);
    });
    lay(out, detours, legsAt);
};
const placeDetourLabels = (k, out, ix, lanes, detours) => {
    const moved = new Set(Array.map(detours, (t) => t.i));
    const blocked = Array.filter(ix.boxes, (_, i) => ix.meta[i]?.[1] !== 1);
    Array.forEach(k.graph.edges, (e, i) => {
        const r = out.routes[i] ?? P.NONE;
        if (moved.has(i) || e.label === undefined)
            return;
        if (!globalThis.Number.isNaN(out.labels[i * 2] ?? NaN)) {
            blocked.push(boxAt(e.label.width, e.label.height, P.v(out.labels, i * 2), P.v(out.labels, i * 2 + 1)));
        }
        else if (r.length === 8)
            blocked.push(boxAt(e.label.width, e.label.height, G.cubicMid(r, 0), G.cubicMid(r, 1)));
    });
    const hit = (list, b) => Array.some(list, (o) => G.overlaps(o, b[0], b[1], b[2], b[3], 0));
    for (const { d, i } of detours) {
        const lb = k.graph.edges[i]?.label;
        if (lb === undefined)
            continue;
        const lo = Math.min(d.leaveAt, d.enterAt);
        const hi = Math.max(d.leaveAt, d.enterAt);
        const lines = Array.flatMap(lanes, ({ d: o }) => {
            if (o === d)
                return [];
            const p = Math.min(o.leaveAt, o.enterAt);
            const q = Math.max(o.leaveAt, o.enterAt);
            return [o.tb ? [o.lane - 1, p, o.lane + 1, q] : [p, o.lane - 1, q, o.lane + 1]];
        });
        const at = (pos) => d.tb ? boxAt(lb.width, lb.height, d.lane, pos) : boxAt(lb.width, lb.height, pos, d.lane);
        const free = (pos, apart) => !hit(blocked, at(pos)) && !(apart && hit(lines, at(pos)));
        const mid = (lo + hi) / 2;
        const pos = scanOut(mid, (hi - lo) / 2, (s) => free(s, true)) ?? scanOut(mid, (hi - lo) / 2, (s) => free(s, false)) ??
            mid;
        if (d.tb)
            setLabel(out, i, d.lane, pos);
        else
            setLabel(out, i, pos, d.lane);
        blocked.push(at(pos));
    }
};
export const around = (k, out) => {
    let ix;
    const gap = k.edgeGap;
    const wanted = Array.flatMap(k.graph.edges, (e, i) => {
        const r = out.routes[i];
        const a = boxOf(k, out, e.from);
        const b = boxOf(k, out, e.to);
        if (r === undefined || r.length < 8 || e.from === e.to || a === undefined || b === undefined)
            return [];
        ix ??= indexBoxes(k, out);
        const blocks = obstaclesFor(k, ix, e.from, e.to, false);
        return throughBoxes(r, blocks) ? [{ i, e, a, b, blocks, far: Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) }] : [];
    }).sort((p, q) => p.far - q.far);
    if (ix === undefined || wanted.length === 0)
        return;
    const lanes = [];
    // A lane moved out past each lane laid before it that it would run beside, half a label's height apart.
    const past = (h) => (tb, side, lane, lo, hi) => {
        let at = lane;
        for (let moved = true; moved;) {
            moved = false;
            for (const l of lanes) {
                const sep = Math.max(gap, Math.max(l.half, tb ? 0 : h) + 4);
                const p = Math.min(l.d.leaveAt, l.d.enterAt);
                const q = Math.max(l.d.leaveAt, l.d.enterAt);
                if (l.d.tb === tb && Math.abs(at - l.d.lane) < sep - 0.5 && lo < q + gap && hi > p - gap) {
                    at = l.d.lane + side * sep;
                    moved = true;
                }
            }
        }
        return at;
    };
    const cost = (d) => Math.abs(d.lane - d.start) + Math.abs(d.lane - d.end) + Math.abs(d.enterAt - d.leaveAt);
    const detours = [];
    const legsAt = new Map();
    for (const { a, b, blocks, e, i } of wanted) {
        const sz = e.label ?? { width: 0, height: 0 };
        const h = sz.height / 2;
        const tb = bracket(a, b, "TB", blocks, gap, sz.width / 2, past(h));
        const lr = bracket(a, b, "LR", blocks, Math.max(gap, h + 4), h, past(h));
        const d = tb === undefined || (lr !== undefined && cost(lr) < cost(tb)) ? lr : tb;
        if (d === undefined)
            continue;
        lanes.push({ d, half: d.tb ? 0 : h });
        detours.push({ i, d });
        addLeg(legsAt, `${e.from}\u0000${d.tb}\u0000${d.side}`, d, true, a);
        addLeg(legsAt, `${e.to}\u0000${d.tb}\u0000${d.side}`, d, false, b);
    }
    lay(out, detours, legsAt);
    placeDetourLabels(k, out, ix, lanes, detours);
};
/**
 * A route's end inside its box, moved to the box's border: its first (or last) segment made a straight line from the
 * next point to where it meets the border facing that point.
 */
const snapInside = (route, box, atEnd) => {
    const n = route.length;
    const next = atEnd ? n - 8 : 6;
    const nx = P.v(route, next);
    const ny = P.v(route, next + 1);
    const border = P.facing(box[0], box[1], box[2], box[3], nx, ny);
    const segment = atEnd
        ? G.straight(nx, ny, border[0], border[1]).subarray(2)
        : G.straight(border[0], border[1], nx, ny);
    const out = new Float64Array(n);
    out.set(atEnd ? route.subarray(0, n - 6) : segment);
    out.set(atEnd ? segment : route.subarray(8), atEnd ? n - 6 : 8);
    return out;
};
/**
 * A route's end short of its box, carried on to the border: a curve leaving the end along the route's own tangent and
 * meeting the border square to the side facing the end, its handles half the gap long (at least 10 px).
 */
const extendToBorder = (route, box, atEnd, px, py) => {
    const n = route.length;
    const border = P.facing(box[0], box[1], box[2], box[3], px, py);
    const reach = Math.max(10, Math.hypot(border[0] - px, border[1] - py) / 2);
    const handle = atEnd ? n - 4 : 2;
    const tx = px - P.v(route, handle);
    const ty = py - P.v(route, handle + 1);
    const tl = Math.hypot(tx, ty) || 1;
    const curve = [
        px + (tx / tl) * reach,
        py + (ty / tl) * reach,
        border[0] + border[2] * reach,
        border[1] + border[3] * reach,
        border[0],
        border[1]
    ];
    const out = new Float64Array(n + 6);
    if (atEnd) {
        out.set(route);
        out.set(curve, n);
    }
    else {
        // At the start the curve runs the other way: its points reversed, pair by pair.
        for (let j = 0; j < 6; j += 2) {
            out[j] = P.v(curve, 4 - j);
            out[j + 1] = P.v(curve, 5 - j);
        }
        out.set(route, 6);
    }
    return out;
};
/**
 * A line's end at a part that stands in for another, put on that part's border: snapped out when it lies inside,
 * carried on when it stops short, and left as it is when it is on the border already (within 0.75 px).
 */
export const fixEnd = (k, out, i, id, atEnd) => {
    const box = boxOf(k, out, id);
    const route = out.routes[i];
    if (box === undefined || route === undefined)
        return;
    const n = route.length;
    const px = P.v(route, atEnd ? n - 2 : 0);
    const py = P.v(route, atEnd ? n - 1 : 1);
    const dx = Math.abs(px - box[0]);
    const dy = Math.abs(py - box[1]);
    const within = dx < box[2] / 2 - 0.5 && dy < box[3] / 2 - 0.5;
    const onBorder = Math.abs(dx - box[2] / 2) < 0.75 || Math.abs(dy - box[3] / 2) < 0.75;
    if (within)
        out.routes[i] = snapInside(route, box, atEnd);
    else if (!onBorder)
        out.routes[i] = extendToBorder(route, box, atEnd, px, py);
};
