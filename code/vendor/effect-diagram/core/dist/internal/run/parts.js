import * as Look from "@effect-diagram/scene/Look";
import * as Scene from "@effect-diagram/scene/Scene";
import * as Visual from "@effect-diagram/scene/Visual";
import * as Array from "effect/Array";
/** The least x and y a mark's move changes: its transform's offset, else its centre, its outline's points or its corner. */
const least = (m, at) => {
    if (m.transform !== undefined) {
        at.x = Math.min(at.x, m.transform[4]);
        at.y = Math.min(at.y, m.transform[5]);
        return;
    }
    switch (m._tag) {
        case "Ellipse":
            at.x = Math.min(at.x, m.cx);
            at.y = Math.min(at.y, m.cy);
            return;
        case "Path":
            for (const c of m.outline.contours) {
                const p = c.points;
                for (let i = 0; i + 1 < p.length; i += 2) {
                    at.x = Math.min(at.x, p[i] ?? Infinity);
                    at.y = Math.min(at.y, p[i + 1] ?? Infinity);
                }
            }
            return;
        default:
            at.x = Math.min(at.x, m.x);
            at.y = Math.min(at.y, m.y);
    }
};
const whole = (v) => (Number.isFinite(v) && v > 0 && v < 2 ** 52 ? Math.floor(v) : 0);
/** The whole-pixel corner a run of marks moves to: the floor of its least coordinate, or 0 past the origin. */
const cornerOf = (marks) => {
    const at = { x: Infinity, y: Infinity };
    for (const m of marks)
        least(m, at);
    return { x: whole(at.x), y: whole(at.y) };
};
/** The marks in runs, each run the longest stretch drawing one part (or none), in drawing order. */
const runsOf = (marks) => {
    const runs = [];
    for (const m of marks) {
        const last = runs[runs.length - 1];
        if (last !== undefined && last[0]?.part === m.part)
            last.push(m);
        else
            runs.push([m]);
    }
    return runs;
};
/** How far a leaf at `from` reaches to take in marks out to `to`, within `room`: the drawing's own size. */
const reach = (from, to, room) => Math.max(0, (Number.isFinite(to) ? Math.min(room, Math.ceil(to)) : room) - from);
/** A run's leaf's size, at its corner. */
const sizeOf = (run, scene, corner, sizing) => {
    if (sizing === "rest")
        return [Math.max(0, scene.width - corner.x), Math.max(0, scene.height - corner.y)];
    const box = Scene.bounds(run);
    return [reach(corner.x, box.x + box.width, scene.width), reach(corner.y, box.y + box.height, scene.height)];
};
/** One run as a scene leaf at its corner, bound to its part's key when it draws one. */
const leafOf = (run, scene, seen, sizing) => {
    const corner = cornerOf(run);
    const local = corner.x === 0 && corner.y === 0
        ? run
        : Array.map(run, (m) => Scene.move(m, { x: -corner.x, y: -corner.y }));
    const [width, height] = sizeOf(run, scene, corner, sizing);
    const leaf = Visual.fromScene({ ...Scene.empty(width, height), marks: local }).pipe(Visual.place(corner));
    const part = run[0]?.part;
    if (part === undefined)
        return leaf;
    const n = (seen.get(part) ?? 0) + 1;
    seen.set(part, n);
    return Visual.bind(leaf, Visual.ref(n === 1 ? part : `${part}#${n}`));
};
/**
 * A drawn scene as a visual of its parts (see the module), the canvas filled by `solver` when a layout solver placed
 * them, each leaf sized as `sizing` says (the rest of the drawing from its corner unless told).
 */
export const partsOf = (scene, solver, sizing = "rest") => {
    const seen = new Map();
    const leaves = Array.map(runsOf(scene.marks), (run) => leafOf(run, scene, seen, sizing));
    const parts = Visual.canvas(leaves, solver === undefined ? undefined : { solver });
    return Visual.withBackdrop(Visual.fromScene({ ...scene, marks: [] }), parts);
};
/** A drawn scene as a type's visual: painted in the attempt's look as `draw` paints it, then taken apart. */
const visualOf = (drawn, env, draws) => {
    const [scene] = Scene.legible(Scene.repaint(Look.paint(drawn, env.style, env.look, draws), env.look), env.look);
    const solved = Array.some(env.engines, (e) => e.name === scene.engine);
    return partsOf(scene, solved ? scene.engine : undefined, "reach");
};
/**
 * A drawing's run giving its visual when it ends (see the module); on the way it peeks the scenes the run peeks, a
 * layout's best so far.
 */
export const pictured = (run, env, draws = []) => {
    let made;
    return {
        get units() {
            return run.units;
        },
        step: (budget) => {
            const scene = run.step(budget);
            if (scene === undefined)
                return undefined;
            if (made?.scene !== scene)
                made = { scene, visual: visualOf(scene, env, draws) };
            return made.visual;
        },
        peek: () => run.peek?.()
    };
};
