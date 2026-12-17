/**
 * Plain line-end markers: how long a look's marker is drawn on a stroke, and its unit-box points (tip at x = 1, the
 * line along y = 0.5) set at a line's end along its tangent. No Effect and no Schema.
 */
/**
 * How long a marker of `size` (6 unless given; 0 to 24, not a number as 0) is drawn on a stroke `strokeWidth` wide:
 * its size times 0.8 of the stroke, at least once.
 */
export declare const markerLength: (size: number | undefined, strokeWidth: number) => number;
/**
 * A marker's unit-box points (flat, `u0, v0, u1, v1, …`) set at the tip `(x, y)` pointing along the unit tangent
 * `(tx, ty)`, `len` long and wide: the unit box's x = 1 on the tip, its y = 0.5 on the line.
 */
export declare const placeMarker: (unit: ArrayLike<number>, x: number, y: number, tx: number, ty: number, len: number) => Array<number>;
