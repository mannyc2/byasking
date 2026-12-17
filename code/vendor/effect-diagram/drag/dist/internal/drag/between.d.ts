/**
 * A `between`'s weights by where its targets sit: inside their hull, the pointer's barycentric weights in the Delaunay
 * triangle it falls in, so the blend is each state exactly at its target; outside, the pointer projected onto the
 * hull's nearest edge, so at most two states weigh. Two targets, or targets on a line: the nearest segment. Plain.
 *
 * `outside: "project"` and `"nearest-edge"` read the same here: the hull is convex, so the nearest point on it lies on
 * its nearest edge. `interpolation: "natural-neighbor"` is weighed as `"delaunay"` until v2.1 (Sibson's weights).
 */
import type * as Scene from "@effect-diagram/scene/Scene";
type Point = Scene.Point;
type Tri = readonly [number, number, number];
/** The Delaunay triangles of distinct points, by Bowyer-Watson: a handful of states, so plain and quadratic. */
export declare const delaunay: (pts: ReadonlyArray<Point>) => ReadonlyArray<Tri>;
/**
 * `p` projected onto the segment `ab`: how far along it (0 to 1) and how far from it. `p` is the pointer, or where a
 * blend's member puts the grabbed point (view.ts `twinsPassed`).
 */
export declare const onSegment: (a: Point, b: Point, p: Point) => {
    readonly t: number;
    readonly d: number;
};
/**
 * The weights of distinct targets at `p`, summing to 1: barycentric in the Delaunay triangle `p` falls in, else on the
 * hull's nearest edge (on the nearest segment between neighbours, where the targets lie on a line).
 */
export declare const weightsAt: (pts: ReadonlyArray<Point>, p: Point) => ReadonlyArray<number>;
export {};
