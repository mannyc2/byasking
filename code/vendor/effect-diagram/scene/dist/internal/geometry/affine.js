import { lerp, rad } from "./vec.js";
/** The map that changes nothing. */
export const ID = [1, 0, 0, 1, 0, 0];
/** `q` then `p`: the map that applies `q` first. */
// dprint-ignore: the six products
export const times = (p, q) => [
    p[0] * q[0] + p[2] * q[1], p[1] * q[0] + p[3] * q[1], p[0] * q[2] + p[2] * q[3], p[1] * q[2] + p[3] * q[3],
    p[0] * q[4] + p[2] * q[5] + p[4], p[1] * q[4] + p[3] * q[5] + p[5]
];
/** The map's determinant: how it scales area (negative when it flips). */
export const det = (m) => m[0] * m[3] - m[1] * m[2];
/** The map undone; none when it flattens the plane, its determinant 0, too small, or not a number. */
export const invert = (m) => {
    const [a, b, c, d, e, f] = m;
    const k = a * d - b * c;
    if (!(Math.abs(k) > 1e-12))
        return undefined;
    return [d / k, -b / k, -c / k, a / k, (c * f - d * e) / k, (b * e - a * f) / k];
};
/** The point `(x, y)` mapped; as it is when there is no map. */
export const applyXY = (m, x, y) => m === undefined ? { x, y } : { x: m[0] * x + m[2] * y + m[4], y: m[1] * x + m[3] * y + m[5] };
/** A point mapped; as it is when there is no map. */
export const apply = (m, p) => applyXY(m, p.x, p.y);
/** A flat list of points (`x0, y0, x1, y1, …`) mapped, as a new list. */
export const mapFlat = (m, points) => {
    const out = new Array(points.length);
    for (let i = 0; i + 1 < points.length; i += 2) {
        const x = points[i] ?? 0;
        const y = points[i + 1] ?? 0;
        out[i] = m[0] * x + m[2] * y + m[4];
        out[i + 1] = m[1] * x + m[3] * y + m[5];
    }
    return out;
};
/** The map that moves by `(dx, dy)`. */
export const translation = (dx, dy) => [1, 0, 0, 1, dx, dy];
/** The map that turns by `rotate` degrees (clockwise on a screen whose y points down), scales by `scale`, then moves. */
export const similarity = (rotate, scale, x = 0, y = 0) => {
    const c = Math.cos(rad(rotate)) * scale;
    const s = Math.sin(rad(rotate)) * scale;
    return [c, s, -s, c, x, y];
};
/** A map turned, scaled and sheared apart (QR); none when it flips or flattens. */
export const polar = (m) => {
    const sx = Math.hypot(m[0], m[1]);
    const k = m[0] * m[3] - m[1] * m[2];
    return sx > 1e-9 && k > 1e-9
        ? { sx, sy: k / sx, sh: (m[0] * m[2] + m[1] * m[3]) / (sx * sx), r: Math.atan2(m[1], m[0]) }
        : undefined;
};
/** A turn and its parts put back together, moved by `(tx, ty)`. */
export const fromPolar = (p, tx, ty) => {
    const c = Math.cos(p.r);
    const s = Math.sin(p.r);
    return [c * p.sx, s * p.sx, c * p.sx * p.sh - s * p.sy, s * p.sx * p.sh + c * p.sy, tx, ty];
};
/** A turn `d` (radians) taken the shortest way round: in (−π, π]. */
export const shortestTurn = (d) => d > Math.PI ? d - 2 * Math.PI : d < -Math.PI ? d + 2 * Math.PI : d;
/**
 * Two maps mixed at `t`, past either end too (the parallax of a layer nearer than the world is over 1): turned, scaled
 * and sheared apart, so a half turn stays a turn, and moved in a straight line. Exact at both ends. A map that flips
 * or flattens has no polar parts, so a mix with one blends the entries.
 */
export const mix = (x, y, t, options) => {
    if (t === 0)
        return x;
    if (t === 1)
        return y;
    const a = polar(x);
    const b = polar(y);
    if (options?.transform === "matrix" || a === undefined || b === undefined) {
        // dprint-ignore: the six entries
        return [lerp(x[0], y[0], t), lerp(x[1], y[1], t), lerp(x[2], y[2], t), lerp(x[3], y[3], t), lerp(x[4], y[4], t), lerp(x[5], y[5], t)];
    }
    const dr = options?.rotation === "literal" ? b.r - a.r : shortestTurn(b.r - a.r);
    return fromPolar({ r: a.r + dr * t, sx: lerp(a.sx, b.sx, t), sy: lerp(a.sy, b.sy, t), sh: lerp(a.sh, b.sh, t) }, lerp(x[4], y[4], t), lerp(x[5], y[5], t));
};
