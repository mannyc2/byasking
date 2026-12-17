import { invert } from "../geometry/affine.js";
import type * as Scene from "../scene/sceneTypes.js";
import type { Laid, Shape } from "./laid.js";
import type { AnchorExpr, Ref } from "./visualTypes.js";
/** A node as anchors see it: its box at rest, its outline's shape, and its pose's map (none at rest). */
export interface Target {
    readonly box: Scene.Box;
    readonly shape: Shape;
    readonly matrix?: Scene.Matrix | undefined;
}
/** The shape a node is traced by: a backdrop's when it has one. */
export declare const shapeOf: (l: Laid) => Shape;
/**
 * The point of a node's outline (or box) on the ray from its centre toward a point at rest, where the ray last leaves
 * it; the centre when the node has no size or the point is the centre.
 */
export declare const trace: (t: Target, toward: Scene.Point, box: boolean) => Scene.Point;
/** What an endpoint snaps to: the outline, the box, or nothing (the anchor exactly). */
type Snap = "outline" | "box" | "exact";
/** A point of the anchor algebra, its refs looked up as targets. */
export declare const point: (expr: AnchorExpr, lookup: (ref: Ref) => Target, snap?: Snap) => Scene.Point;
/** The refs an anchor reads, in order. */
export declare const refsOf: (expr: AnchorExpr) => ReadonlyArray<Ref>;
/** The node an endpoint is the centre of, when it is one: such an end is cut where the line leaves the node. */
export declare const centred: (expr: AnchorExpr) => Ref | undefined;
/** A map undone: none when it flattens the plane or is not a number (`Geometry.invert`). */
export { invert };
/** A centred end cut where the line toward `next` leaves the node's outline (or box), the node posed. */
export declare const cut: (t: Target, next: Scene.Point, box: boolean) => Scene.Point;
/** The direction a spot faces out of its box, for a curve's tangent: none for the centre. */
export declare const facing: (expr: AnchorExpr) => Scene.Point | undefined;
