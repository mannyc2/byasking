/** A box as a tuple: x, y, width and height. */
export type Box = readonly [x: number, y: number, w: number, h: number];
/** A box as an object: x, y, width and height, as a scene's rectangles hold them. */
export type Rect = {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
};
/** A line segment from (x0, y0) to (x1, y1). */
export type Seg = readonly [x0: number, y0: number, x1: number, y1: number];
/** Axis-aligned tuple-box overlap test (open intervals, optional horizontal `gap`). */
export declare const meets: (a: Box, b: Box, gap?: number) => boolean;
/** Axis-aligned object-rect overlap test (open intervals, optional horizontal `gap`). */
export declare const hits: (a: Rect, b: Rect, gap?: number) => boolean;
/** Intersection area of two tuple boxes (0 when disjoint). */
export declare const overlapArea: (a: Box, b: Box) => number;
/** Segment-box intersection test (Liang-Barsky). */
export declare const crosses: ([x0, y0, x1, y1]: Seg, [l, t, w, h]: Box) => boolean;
/** Picks the first candidate with score 0, else the candidate with minimum score. */
export declare const cheapest: <T>(spots: ReadonlyArray<T>, score: (s: T) => number, fallback: T) => readonly [T, number];
/** Places `[start, end]` in the first lane whose previous end clears `start` by `gap`, mutating `ends`. */
export declare const placeLane: (ends: Array<number>, start: number, end: number, gap?: number) => number;
/** Greedy 1D lane packing for `[start, end]` intervals sorted by `start`; returns each item's lane and total count. */
export declare const packLanes1D: (runs: ReadonlyArray<readonly [number, number]>, gap?: number) => {
    readonly of: Array<number>;
    readonly count: number;
};
/** Left-to-right wrapping cursor starting at `(x0, y0)` inside `maxWidth` with `gapX`/`gapY`. */
export declare const flowWrap: (x0: number, y0: number, maxWidth: number, gapX: number, gapY: number) => {
    place: (w: number, h: number) => readonly [number, number];
    bottom: () => number;
};
