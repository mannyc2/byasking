import * as Array from "effect/Array";
import * as Number from "effect/Number";
import * as Order from "effect/Order";
const EPS = 1e-9;
const ORIGIN = { x: 0, y: 0 };
const nth = (pts, i) => pts[i] ?? ORIGIN;
const orient = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
/** Whether `p` lies inside the circle through the triangle's corners, whichever way round they go. */
const inCircle = (a, b, c, p) => {
    const ax = a.x - p.x;
    const ay = a.y - p.y;
    const bx = b.x - p.x;
    const by = b.y - p.y;
    const cx = c.x - p.x;
    const cy = c.y - p.y;
    const det = (ax * ax + ay * ay) * (bx * cy - cx * by) - (bx * bx + by * by) * (ax * cy - cx * ay) +
        (cx * cx + cy * cy) * (ax * by - bx * ay);
    return orient(a, b, c) > 0 ? det > EPS : det < -EPS;
};
/** The Delaunay triangles of distinct points, by Bowyer-Watson: a handful of states, so plain and quadratic. */
export const delaunay = (pts) => {
    const n = pts.length;
    if (n < 3)
        return [];
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const p of pts) {
        minX = Math.min(minX, p.x);
        minY = Math.min(minY, p.y);
        maxX = Math.max(maxX, p.x);
        maxY = Math.max(maxY, p.y);
    }
    const d = Math.max(maxX - minX, maxY - minY, 1) * 20;
    const mx = (minX + maxX) / 2;
    const my = (minY + maxY) / 2;
    const all = [...pts, { x: mx - d, y: my - d }, { x: mx + d, y: my - d }, { x: mx, y: my + d }];
    let tris = [[n, n + 1, n + 2]];
    for (let i = 0; i < n; i++) {
        const p = nth(all, i);
        const bad = Array.filter(tris, ([a, b, c]) => inCircle(nth(all, a), nth(all, b), nth(all, c), p));
        if (bad.length === 0)
            continue;
        const count = new Map();
        const seen = new Map();
        for (const [a, b, c] of bad) {
            for (const [u, v] of [[a, b], [b, c], [c, a]]) {
                const k = u < v ? `${u},${v}` : `${v},${u}`;
                seen.set(k, (seen.get(k) ?? 0) + 1);
                count.set(k, [u, v]);
            }
        }
        tris = Array.filter(tris, (t) => !bad.includes(t));
        for (const [k, [u, v]] of count)
            if (seen.get(k) === 1)
                tris.push([u, v, i]);
    }
    return Array.filter(tris, ([a, b, c]) => a < n && b < n && c < n && Math.abs(orient(nth(all, a), nth(all, b), nth(all, c))) > EPS);
};
/**
 * `p` projected onto the segment `ab`: how far along it (0 to 1) and how far from it. `p` is the pointer, or where a
 * blend's member puts the grabbed point (view.ts `twinsPassed`).
 */
export const onSegment = (a, b, p) => {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len2 = dx * dx + dy * dy;
    const t = len2 < EPS ? 0 : Number.clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / len2, { minimum: 0, maximum: 1 });
    return { t, d: Math.hypot(a.x + t * dx - p.x, a.y + t * dy - p.y) };
};
/** Weights on the nearest of some segments, by index pairs: `1 - t` and `t` on its ends. */
const nearestEdge = (pts, edges, p) => {
    const w = Array.map(pts, () => 0);
    let best;
    for (const [u, v] of edges) {
        const s = onSegment(nth(pts, u), nth(pts, v), p);
        if (best === undefined || s.d < best.d)
            best = { u, v, ...s };
    }
    if (best === undefined)
        return w;
    w[best.u] = 1 - best.t;
    w[best.v] = (w[best.v] ?? 0) + best.t;
    return w;
};
/**
 * The weights of distinct targets at `p`, summing to 1: barycentric in the Delaunay triangle `p` falls in, else on the
 * hull's nearest edge (on the nearest segment between neighbours, where the targets lie on a line).
 */
export const weightsAt = (pts, p) => {
    if (pts.length === 1)
        return [1];
    const tris = delaunay(pts);
    for (const [a, b, c] of tris) {
        const A = nth(pts, a);
        const B = nth(pts, b);
        const C = nth(pts, c);
        const det = (B.y - C.y) * (A.x - C.x) + (C.x - B.x) * (A.y - C.y);
        const l1 = ((B.y - C.y) * (p.x - C.x) + (C.x - B.x) * (p.y - C.y)) / det;
        const l2 = ((C.y - A.y) * (p.x - C.x) + (A.x - C.x) * (p.y - C.y)) / det;
        const l3 = 1 - l1 - l2;
        if (l1 >= -EPS && l2 >= -EPS && l3 >= -EPS) {
            const w = Array.map(pts, () => 0);
            w[a] = Math.max(0, l1);
            w[b] = Math.max(0, l2);
            w[c] = Math.max(0, l3);
            return w;
        }
    }
    if (tris.length > 0) {
        // Outside the hull: its edges are those of one triangle only.
        const seen = new Map();
        const twice = new Set();
        for (const [a, b, c] of tris) {
            for (const [u, v] of [[a, b], [b, c], [c, a]]) {
                const k = u < v ? `${u},${v}` : `${v},${u}`;
                if (seen.has(k))
                    twice.add(k);
                else
                    seen.set(k, [u, v]);
            }
        }
        const hull = [];
        for (const [k, e] of seen)
            if (!twice.has(k))
                hull.push(e);
        return nearestEdge(pts, hull, p);
    }
    // On a line: neighbours along it.
    const order = Array.sort(Array.map(pts, (_, i) => i), Order.combine(Order.mapInput(Order.Number, (i) => nth(pts, i).x), Order.mapInput(Order.Number, (i) => nth(pts, i).y)));
    const edges = [];
    for (let k = 1; k < order.length; k++)
        edges.push([order[k - 1] ?? 0, order[k] ?? 0]);
    return nearestEdge(pts, edges, p);
};
