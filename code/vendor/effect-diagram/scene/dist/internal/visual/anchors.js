/**
 * Anchors: the points of the Fletcher / CeTZ algebra on laid-out nodes. A named spot or an angle is traced on the
 * node's outline (its rectangle, rounded corners, ellipse or path, every contour of it, or its backdrop's) with
 * `Scene.trace`, at the crossing farthest along the ray from the node's centre (a concave node's outer side, a ring's
 * outer contour), the trace taken where the node is at rest and then carried through the node's pose, so a posed
 * node's anchor is on its posed outline.
 */
import * as Option from "effect/Option";
import { applyXY, invert } from "../geometry/affine.js";
import { center, spot } from "../geometry/box.js";
import { trace as traceMark } from "../scene/trace.js";
import { SPOT } from "./arrange.js";
/** The shape a node is traced by: a backdrop's when it has one. */
export const shapeOf = (l) => {
    if (l.shape._tag !== "Like")
        return l.shape;
    const back = l.children[l.shape.index];
    return back === undefined ? { _tag: "Box" } : shapeOf(back);
};
const markOf = (t) => {
    const { x, y, width, height } = t.box;
    switch (t.shape._tag) {
        case "Ellipse":
            return {
                _tag: "Ellipse",
                id: "",
                role: "node",
                cx: x + width / 2,
                cy: y + height / 2,
                rx: width / 2,
                ry: height / 2
            };
        case "Poly":
            return { _tag: "Path", id: "", role: "node", outline: t.shape.outline, transform: [1, 0, 0, 1, x, y] };
        case "Rect":
            return { _tag: "Rect", id: "", role: "node", x, y, width, height, radius: t.shape.radius };
        default:
            return { _tag: "Rect", id: "", role: "node", x, y, width, height };
    }
};
/**
 * The point of a node's outline (or box) on the ray from its centre toward a point at rest, where the ray last leaves
 * it; the centre when the node has no size or the point is the centre.
 */
export const trace = (t, toward, box) => {
    const b = t.box;
    const c = center(b);
    if (b.width <= 0 || b.height <= 0)
        return c;
    const mark = markOf(box ? { box: b, shape: { _tag: "Box" } } : t);
    return Option.getOrElse(traceMark(mark, { x: toward.x - c.x, y: toward.y - c.y }, { origin: c }), () => c);
};
/** Where a spot of a box is. */
const spotOf = (b, name) => spot(b, ...SPOT[name]);
const moved = (t, p) => (t.matrix === undefined ? p : applyXY(t.matrix, p.x, p.y));
/** A point of the anchor algebra, its refs looked up as targets. */
export const point = (expr, lookup, snap = "outline") => {
    switch (expr._tag) {
        case "AnchorRef": {
            const t = lookup(expr.ref);
            const at = spotOf(t.box, expr.spot);
            return moved(t, snap === "outline" && expr.spot !== "center" ? trace(t, at, false) : at);
        }
        case "Angle": {
            const t = lookup(expr.ref);
            const c = center(t.box);
            const r = (expr.deg * Math.PI) / 180;
            const far = t.box.width + t.box.height + 1;
            return moved(t, trace(t, { x: c.x + Math.cos(r) * far, y: c.y + Math.sin(r) * far }, snap !== "outline"));
        }
        case "Lerp": {
            const a = point(expr.a, lookup, snap);
            const b = point(expr.b, lookup, snap);
            return { x: a.x + (b.x - a.x) * expr.t, y: a.y + (b.y - a.y) * expr.t };
        }
        case "Hv": {
            const a = point(expr.a, lookup, snap);
            const b = point(expr.b, lookup, snap);
            return { x: b.x, y: a.y };
        }
        case "Vh": {
            const a = point(expr.a, lookup, snap);
            const b = point(expr.b, lookup, snap);
            return { x: a.x, y: b.y };
        }
        case "Offset": {
            const p = point(expr.base, lookup, snap);
            return { x: p.x + expr.dx, y: p.y + expr.dy };
        }
    }
};
/** The refs an anchor reads, in order. */
export const refsOf = (expr) => {
    switch (expr._tag) {
        case "AnchorRef":
        case "Angle":
            return [expr.ref];
        case "Lerp":
        case "Hv":
        case "Vh":
            return [...refsOf(expr.a), ...refsOf(expr.b)];
        case "Offset":
            return refsOf(expr.base);
    }
};
/** The node an endpoint is the centre of, when it is one: such an end is cut where the line leaves the node. */
export const centred = (expr) => expr._tag === "AnchorRef" && expr.spot === "center" ? expr.ref : undefined;
/** A map undone: none when it flattens the plane or is not a number (`Geometry.invert`). */
export { invert };
/** A centred end cut where the line toward `next` leaves the node's outline (or box), the node posed. */
export const cut = (t, next, box) => {
    const back = t.matrix === undefined ? undefined : invert(t.matrix);
    const toward = back === undefined ? next : applyXY(back, next.x, next.y);
    return moved(t, trace(t, toward, box));
};
/** The direction a spot faces out of its box, for a curve's tangent: none for the centre. */
export const facing = (expr) => {
    if (expr._tag === "Offset")
        return facing(expr.base);
    if (expr._tag !== "AnchorRef" || expr.spot === "center")
        return undefined;
    const [u, v] = SPOT[expr.spot];
    const x = u * 2 - 1;
    const y = v * 2 - 1;
    const n = Math.hypot(x, y);
    return { x: x / n, y: y / n };
};
