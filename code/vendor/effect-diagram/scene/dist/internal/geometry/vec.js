/**
 * Plain 2D vectors: angles in degrees and radians, a blend of two numbers exact at both ends, distances, and a unit
 * direction that stays a direction when the vector is none. No Effect and no Schema: these run in hot loops.
 */
/** Degrees as radians. */
export const rad = (deg) => (deg * Math.PI) / 180;
/** Radians as degrees. */
export const deg = (rad) => (rad * 180) / Math.PI;
/** `a` blended toward `b` by `t`: exact at both ends (`lerp(a, b, 1) === b` for every finite pair), past them too. */
export const lerp = (a, b, t) => a * (1 - t) + b * t;
/** How far apart two points are. */
export const dist = (ax, ay, bx, by) => Math.hypot(bx - ax, by - ay);
/** The vector `(x, y)` scaled to length 1; `fallback` (along x) when it has no length or is not a number. */
export const unit = (x, y, fallback = [1, 0]) => {
    const d = Math.hypot(x, y);
    return d > 0 && Number.isFinite(d) ? [x / d, y / d] : fallback;
};
