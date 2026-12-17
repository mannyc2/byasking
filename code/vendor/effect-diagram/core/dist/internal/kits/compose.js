import * as Scene from "@effect-diagram/scene/Scene";
import * as Visual from "@effect-diagram/scene/Visual";
import * as Array from "effect/Array";
import * as Result from "effect/Result";
/** What a run of marks is keyed by: its part, else the frame. */
const FRAME = "~frame";
const runsOf = (marks) => {
    const runs = [];
    for (const m of marks) {
        const part = m.part ?? FRAME;
        const last = runs.at(-1);
        if (last?.part === part)
            last.marks.push(m);
        else
            runs.push({ part, marks: [m] });
    }
    return runs;
};
/** A part's node: its marks in its own coordinates as one bulk leaf, at its box (marks at the origin move not). */
const nodeOf = (type, part, box, marks) => Visual.marks({
    key: `${type}/${part}`,
    version: 1,
    size: { width: Math.max(0, box.width), height: Math.max(0, box.height) },
    data: box.x === 0 && box.y === 0 ? marks : Array.map(marks, (m) => Scene.move(m, { x: -box.x, y: -box.y })),
    encode: (m) => m
}).pipe(Visual.place({ x: box.x, y: box.y }));
/**
 * A drawing as a visual: a node per run of each part's marks on a canvas in drawing order, at the part's box where a
 * layout placed it, else at the origin as far as its marks reach (the type placed them itself, in its own coordinates).
 */
export const visualOf = (type, marks, boxes) => {
    const byPart = new Map();
    for (const m of marks) {
        const part = m.part ?? FRAME;
        const list = byPart.get(part);
        if (list === undefined)
            byPart.set(part, [m]);
        else
            list.push(m);
    }
    const known = new Map();
    const boxOf = (part) => {
        const had = known.get(part);
        if (had !== undefined)
            return had;
        const given = part === FRAME ? undefined : boxes?.(part);
        const reach = given ?? Scene.bounds(byPart.get(part) ?? []);
        const box = given ?? { x: 0, y: 0, width: reach.x + reach.width, height: reach.y + reach.height };
        known.set(part, box);
        return box;
    };
    return Visual.canvas(Array.map(runsOf(marks), (r) => nodeOf(type, r.part, boxOf(r.part), r.marks)));
};
/**
 * The marks a kit drew, compiled through the public `Visual` (`visualOf`, then `Visual.compileSync` with the look and
 * the measure): where they were drawn, in the same order.
 */
export const compose = (type, marks, env, boxes) => Result.getOrThrow(Visual.compileSync(visualOf(type, marks, boxes), { look: env.look, measure: env.measure })).marks;
/** Of a drawing's marks, how many a layout's box placed (the type's solver), and how many in all. */
export const placedShare = (marks, boxes) => ({
    placed: Array.countBy(marks, (m) => m.part !== undefined && boxes?.(m.part) !== undefined),
    all: marks.length
});
