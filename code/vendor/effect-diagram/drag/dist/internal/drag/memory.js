/**
 * A drag's memory, as tagged state machines with no illegal flag combinations: one leaf per discrete state, with its
 * target and status; each `vary`'s numbers and slope; each `between`'s blend by its join; the state shown. Also what the
 * memory reads of a scene: each part's main mark, and where a grab sits in it. Every distance is in the scene's px
 * (the feel's screen px over the camera's zoom). Plain, and owned by the actor's fiber alone (`engine.ts`): nothing
 * else reads or writes it.
 */
import * as Scene from "@effect-diagram/scene/Scene";
import * as Units from "@effect-diagram/scene/Units";
import * as Array from "effect/Array";
import * as Number from "effect/Number";
import { fitsConstraint, nudged } from "./nodes.js";
/**
 * The feel in the scene's px at `zoom` screen px per scene px (1 where the zoom is not a number above 0), pressed on
 * `scene`.
 */
export const feelOf = (config, zoom, scene) => {
    const z = globalThis.Number.isFinite(zoom) && zoom > 0 ? zoom : 1;
    return {
        scale: 1 / z,
        admit: Units.value(config.admitPx) / z,
        stickiness: Units.value(config.stickinessPx) / z,
        far: Units.value(config.farPx) / z,
        jitter: Units.value(config.jitterPx) / z,
        admitMs: Math.max(1, Units.value(config.admitMs)),
        fade: Math.hypot(scene.width, scene.height)
    };
};
export const isDrawn = (leaf) => leaf.status._tag === "Drawn";
export const isBad = (leaf) => leaf.status._tag === "Bad";
export const leafScene = (leaf) => leaf.status._tag === "Drawn" ? leaf.status.scene : undefined;
/** A leaf's model, while it is kept: checked, or drawn and kept (a switch's, a chain's, a blend's by a join). */
export const leafModel = (leaf) => leaf.status._tag === "Checked" || leaf.status._tag === "Drawn" ? leaf.status.next : undefined;
export const CENTER_GRAB = { _tag: "Body", u: 0.5, v: 0.5 };
export const EMPTY_ACTIVE = { _tag: "Empty" };
export const emptyShown = () => ({
    active: EMPTY_ACTIVE,
    floating: false,
    during: [],
    onDrop: [],
    chaining: false,
    far: new Set()
});
export const isFinitePoint = (p) => globalThis.Number.isFinite(p.x) && globalThis.Number.isFinite(p.y);
/**
 * Where the pointer at `p` holds the grabbed point: `p` less the press's offset from it (`offset`). Every state's
 * target is a grabbed point, so whatever reads where the grabbed point is or should be reads it here, as
 * `Drag.targetOf` answers: the match, a snap, the renders' order, a vary's solve, where a floating or varied part is
 * drawn.
 */
export const heldAt = (m, p = m.pointer) => ({
    x: p.x - m.offset.x,
    y: p.y - m.offset.y
});
// A step measures every state's gap: the square root is several times faster than Math.hypot, and pixels never
// overflow it.
export const hyp = (a, b) => Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2);
/** Whether some points all lie within `r` of each other. */
export const huddled = (points, r) => Array.every(points, (p, i) => Array.every(points.slice(i + 1), (q) => hyp(p, q) < r));
export const inBox = (b, p) => Number.between(p.x, { minimum: b.x, maximum: b.x + b.width }) &&
    Number.between(p.y, { minimum: b.y, maximum: b.y + b.height });
/** The smallest box holding both, either absent. */
export const union = (a, b) => {
    if (a === undefined || b === undefined)
        return a ?? b;
    const [x0, y0] = [Math.min(a.x, b.x), Math.min(a.y, b.y)];
    const [x1, y1] = [Math.max(a.x + a.width, b.x + b.width), Math.max(a.y + a.height, b.y + b.height)];
    return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
};
/** A box grown by `d` on every side. */
export const inflate = (b, d) => ({
    x: b.x - d,
    y: b.y - d,
    width: b.width + 2 * d,
    height: b.height + 2 * d
});
export const boxOf = (m) => (m === undefined ? undefined : Scene.bounds([m]));
const applyMatrix = (p, t) => t === undefined ? p : { x: t[0] * p.x + t[2] * p.y + t[4], y: t[1] * p.x + t[3] * p.y + t[5] };
const mainMarkCache = /*#__PURE__*/ new WeakMap();
const IDENTITY = [1, 0, 0, 1, 0, 0];
/**
 * A mark where it is drawn, in the scene's space, as `Scene.hit` sees it: one inside a group with a map, posed, or
 * under a camera carries its whole map (`Scene.worldTransform`) as its transform, with no pose or group left to apply.
 * Any other mark is itself, so it reads as it always did.
 */
export const placedMark = (scene, m) => {
    if (m.group === undefined && m.pose === undefined && scene.camera === undefined)
        return m;
    const world = Scene.worldTransform(scene, m);
    const own = m.transform ?? IDENTITY;
    if (Array.every(world, (n, i) => n === own[i]))
        return m;
    const { group: _group, pose: _pose, ...rest } = m;
    return { ...rest, transform: world };
};
/**
 * Every part's main mark, cached per scene in the scene's order: the mark named as the part, else its first node or
 * series mark (a commit's dot, a bar), each where it is drawn (`placedMark`), so a grab, a state's target and a zone
 * are in the pointer's space even inside a group with a map.
 */
export const mainMarks = (scene) => {
    const cached = mainMarkCache.get(scene);
    if (cached !== undefined)
        return cached;
    const out = new Map();
    for (const m of scene.marks) {
        if (m.part === undefined)
            continue;
        if (m.id === m.part || ((m.role === "node" || m.role === "series") && !out.has(m.part)))
            out.set(m.part, m);
    }
    for (const [part, m] of out)
        out.set(part, placedMark(scene, m));
    mainMarkCache.set(scene, out);
    return out;
};
/** A part's main mark (`mainMarks`). */
export const mainMark = (scene, part) => mainMarks(scene).get(part);
const zoneCache = /*#__PURE__*/ new WeakMap();
/**
 * Every part's zone, cached per scene: the box round every mark that draws the part or shows it (`Scene.ofPart`), each
 * where it is drawn (`placedMark`). A Kanban column's is its lane with its heading; a Cynefin domain, which has no main
 * mark, has its region's with its words.
 */
const zones = (scene) => {
    const cached = zoneCache.get(scene);
    if (cached !== undefined)
        return cached;
    const marks = new Map();
    for (const m of scene.marks) {
        for (const part of [m.part, ...(m.parts ?? [])]) {
            if (part === undefined)
                continue;
            const drawn = marks.get(part);
            if (drawn === undefined)
                marks.set(part, [placedMark(scene, m)]);
            else
                drawn.push(placedMark(scene, m));
        }
    }
    const out = new Map();
    for (const [part, drawn] of marks)
        out.set(part, Scene.bounds(drawn));
    zoneCache.set(scene, out);
    return out;
};
/** Where a scene draws a part, its body as well as its main mark (`zones`): none where no mark draws it. */
export const zoneOf = (scene, part) => zones(scene).get(part);
/** An outline's points, every contour's one after the other: its first is where it starts, its last where it ends. */
const pointsOf = (o) => o.contours.length === 1 ? (o.contours[0]?.points ?? []) : Array.flatMap(o.contours, (c) => c.points);
/** Where the grabbed point sits in a scene (applying `transform` on `Path` endpoints). */
export const grabIn = (scene, part, grab) => {
    const m = mainMark(scene, part);
    if (m === undefined)
        return undefined;
    if (grab._tag === "End") {
        if (m._tag === "Path" && pointsOf(m.outline).length >= 2) {
            const p = pointsOf(m.outline);
            const i = grab.end === "from" ? 0 : p.length - 2;
            return applyMatrix({ x: p[i] ?? 0, y: p[i + 1] ?? 0 }, m.transform);
        }
        const b = Scene.bounds([m]);
        return { x: b.x + 0.5 * b.width, y: b.y + 0.5 * b.height };
    }
    const b = Scene.bounds([m]);
    return { x: b.x + grab.u * b.width, y: b.y + grab.v * b.height };
};
/**
 * A line's end zone, CSS px from the end: half the board's least target (24 px across, WCAG 2.5.8), the plate the
 * board reads a press beside a line within. Read in the scene's px at its fit, the camera's zoom aside, so the engine
 * and the catalog, which knows no camera, read a press alike (D7).
 */
const END_ZONE = 12;
/**
 * Where a press fell on a part: a line's end, when the part has ends (`ends`) and is drawn as an open line with
 * endpoints: the nearer, where the press is within its zone (`END_ZONE`) or the line has no body a press moves
 * (`body`, a sequence's message has: its place among the steps); else its box (a line pressed past both ends' zones,
 * a part with no ends, a closed outline, such as a Sankey band, which holds the shape for a value drag).
 */
export const grabOf = (scene, part, at, ends = true, body = false) => {
    const finite = isFinitePoint(at);
    const m = mainMark(scene, part);
    if (m?._tag === "Path" && Array.every(m.outline.contours, (c) => !c.closed) && ends && pointsOf(m.outline).length >= 2) {
        if (!finite)
            return { _tag: "End", end: "from" };
        const p = pointsOf(m.outline);
        const from = hyp(at, applyMatrix({ x: p[0] ?? 0, y: p[1] ?? 0 }, m.transform));
        const to = hyp(at, applyMatrix({ x: p[p.length - 2] ?? 0, y: p[p.length - 1] ?? 0 }, m.transform));
        if (!body || Math.min(from, to) <= END_ZONE / (scene.fit.scale || 1)) {
            return { _tag: "End", end: from <= to ? "from" : "to" };
        }
    }
    const b = boxOf(m) ?? { x: finite ? at.x : 0, y: finite ? at.y : 0, width: 0, height: 0 };
    const rel = (d, size) => size <= 0 || !globalThis.Number.isFinite(d) ? 0.5 : Number.clamp(d / size, { minimum: 0, maximum: 1 });
    return { _tag: "Body", u: rel(at.x - b.x, b.width), v: rel(at.y - b.y, b.height) };
};
/** The held part's key once a state is drawn: the target's word for it (a line keyed by its ends follows a moved end). */
export const partAfter = (m, part, choice, grab) => m.heldAfter === undefined ? part : m.heldAfter(part, choice.action, grab ?? m.grab, m.model);
/** The nudge a slope is read off: `+step`, or `-step` where `+step` leaves the constraint (a point at its edge). */
export const reading = (node, i, tried = 0) => {
    if ((tried & 1) === 0) {
        const on = nudged(node, i, 1);
        if (fitsConstraint(node, on))
            return on;
    }
    if ((tried & 2) === 0) {
        const back = nudged(node, i, -1);
        if (fitsConstraint(node, back))
            return back;
    }
    return undefined;
};
/**
 * The grabbed point's offset from a vary's guess at its start numbers, where the start's scene draws it (`start`): what
 * its first render there shows (land.ts `calibrate`), known before it lands, so a solve made at once (a switch's)
 * keeps the grab under the pointer. Nought with no guess or no grabbed point drawn.
 */
const startOffset = (node, start) => {
    const at = start === undefined ? undefined : node.guess?.(node.params);
    return start === undefined || at === undefined ? { x: 0, y: 0 } : { x: start.x - at.x, y: start.y - at.y };
};
export const varyOf = (node, start) => ({
    id: node.id,
    node,
    params: node.params,
    offset: startOffset(node, start),
    choice: node.state(node.params),
    scene: undefined,
    sceneParams: undefined,
    grab: undefined,
    miss: undefined,
    drawn: undefined,
    aim: undefined,
    at: undefined,
    rest: 0,
    // With no guess the slope is read first: the state nudged along each number, one render each.
    wanted: node.guess === undefined ? (node.params.length > 0 ? reading(node, 0) : undefined) : node.params,
    slope: Array.map(node.params, () => undefined),
    probed: Array.map(node.params, () => 0),
    anchor: node.guess === undefined && start !== undefined ? { params: node.params, grab: start } : undefined
});
/** A member's action, as a blend weighs it. */
export const memberAction = (m) => m._tag === "Leaf" ? m.leaf.choice.action : m.vary.choice.action;
/**
 * The state a `between`'s weights blend to by its join: the action from the start to the weighted members' models
 * mixed, keyed by the between and its members' weights to four places (a drop's own key, never a match id). Undefined
 * while a member's model is not known.
 */
export const joinedChoice = (m, id, join, weights) => {
    const shares = Array.map(weights, ([member, w]) => [member, Number.round(w, 4)]);
    const models = Array.flatMap(shares, ([member, w]) => {
        const next = member._tag === "Leaf"
            ? leafModel(member.leaf)
            : m.check(m.model, member.vary.choice.action)?.next;
        return next === undefined ? [] : [[next, w]];
    });
    if (models.length !== weights.length)
        return undefined;
    const named = (member) => member._tag === "Leaf" ? member.leaf.key : member.vary.id;
    const worded = (member) => member._tag === "Leaf" ? member.leaf.choice.label : member.vary.choice.label;
    return {
        key: `${id}@${Array.join(Array.map(shares, ([member, w]) => `${named(member)}:${w}`), "+")}`,
        label: Array.join(Array.map(shares, ([member, w]) => `${worded(member)} ${Number.round(w * 100, 0)}%`), ", "),
        action: join(m.model, Array.filter(models, ([, w]) => w > 0))
    };
};
