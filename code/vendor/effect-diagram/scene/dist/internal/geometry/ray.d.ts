/**
 * Plain rays against polylines: where a ray from a point first crosses a set of rings (flat polylines, `x0, y0, x1,
 * y1, …`). No Effect and no Schema: these run in hot loops.
 */
/**
 * The least `t > 0` at which the ray `(ox, oy) + t·(dx, dy)` crosses a side of one of the rings; Infinity when it
 * crosses none. `t` counts lengths of `(dx, dy)`, so a ray toward a point crosses before it when `t < 1`.
 */
export declare const rayRings: (ox: number, oy: number, dx: number, dy: number, rings: Iterable<ArrayLike<number>>) => number;
