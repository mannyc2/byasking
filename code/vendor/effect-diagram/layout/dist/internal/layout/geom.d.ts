/** How far a quarter circle's cubic reaches toward its corner, as a share of the radius (`Geometry.KAPPA`). */
export declare const K = 0.5523;
export type Pt = readonly [number, number];
export type Box4 = readonly [number, number, number, number];
export type Extent = [number, number, number, number];
/** One coordinate (`axis` 0 for x, 1 for y) at `t` of the cubic whose first handle is at index `i` of a route. */
export declare const bezier: (r: ArrayLike<number>, i: number, t: number, axis: number) => number;
export declare const cubicMid: (r: ArrayLike<number>, axis: number) => number;
/** A route sampled as a polyline: `per` points along each cubic after its start; none for no route. */
export declare const sample: (r: ArrayLike<number>, per?: number) => Array<number>;
export declare const overlaps: (b: Box4, x0: number, y0: number, x1: number, y1: number, pad?: number) => boolean;
export declare const grow: (b: Extent, x0: number, y0: number, x1: number, y1: number) => void;
export declare const growBox: (b: Extent, cx: number, cy: number, w: number, h: number) => void;
export declare const growPts: (b: Extent, p: ArrayLike<number>) => void;
export declare const straight: (x0: number, y0: number, x1: number, y1: number) => Float64Array;
/** A polyline as a chain of cubics: straight runs, corners rounded with `radius` using quarter-circle `K`. */
export declare const rounded: (pts: ReadonlyArray<Pt>, radius: number) => Float64Array;
interface SpatialGrid {
    readonly cell: number;
    readonly some: (x0: number, y0: number, x1: number, y1: number, test: (i: number) => boolean) => boolean;
}
/** 2D spatial hash grid; scans linearly below `minCount` or on wide queries (never drops normal boxes). */
export declare const spatialGrid: (boxes: ReadonlyArray<Box4>, cell?: number, minCount?: number, maxCells?: number) => SpatialGrid;
export {};
