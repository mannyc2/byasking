import * as D from "@effect-diagram/core/kit/Draw";
import * as K from "@effect-diagram/core/kit/Order";
import * as Kernel from "@effect-diagram/doc/Kernel";
import * as Part from "@effect-diagram/doc/Part";
import * as Problem from "@effect-diagram/doc/Problem";
import * as Array from "effect/Array";
import * as Number from "effect/Number";
import * as Option from "effect/Option";
/** An item on line `a` of the major axis and track `b` of the minor. */
const on = (stacked, a, b) => stacked ? { x: { on: b }, y: { on: a, side: "after" } } : { x: { on: a }, y: { on: b, side: "after" } };
/**
 * The tracks and their items: a line per task, its card on the tasks' track and its score's band on the mood's;
 * each run of a section a head before its first task, on a line of its own (stacked) or over the task's.
 */
const tracksOf = ({ gap, lineOf, stacked }, [ts, runs], [colW, ch, sh, band]) => {
    const items = [];
    const major = [];
    for (const i of ts.keys()) {
        const run = Array.findFirst(runs, (r) => r.at[0] === i);
        if (Option.isSome(run)) {
            const { line } = run.value;
            if (stacked)
                major.push(line);
            const place = stacked ? on(stacked, line, "tasks") : on(stacked, lineOf(i), "sections");
            items.push({ id: line, ...place, width: 0, height: sh });
        }
        major.push(lineOf(i));
        items.push({ id: lineOf(i), ...on(stacked, lineOf(i), "tasks"), width: colW, height: ch });
        const size = stacked ? { width: band, height: ch } : { width: colW, height: band };
        items.push({ id: `${lineOf(i)}/score`, ...on(stacked, lineOf(i), "mood"), ...size });
    }
    const tracks = stacked
        ? { x: ["tasks", "mood"], y: major, gap }
        : { x: major, y: [...(runs.length > 0 ? ["sections"] : []), "tasks", "mood"], gap };
    return [tracks, items];
};
export const drawing = (model, context) => {
    const m = context.look.metrics;
    const room = context.width;
    const stacked = context.settings.direction === "TB";
    const margin = D.marginOf(m, room, true);
    const grid = m.space.grid;
    const board = D.board();
    const px = 3 * grid;
    const py = 2 * grid;
    const step = 5 * grid;
    const gap = { x: (stacked ? 6 : 3) * grid, y: 4 * grid };
    const fonts = { name: D.fontOf(m, "body", { weight: 600 }), small: D.fontOf(m, "caption") };
    const em = fonts.name.size;
    const ts = model.tasks;
    const sections = model.sections ?? [];
    const measure = K.measurer(context.measure);
    const [title, top] = K.heading(measure, m, model.title, [margin, room], board.marks);
    const keys = Part.keysOf(ts, { key: "tasks", id: "id" });
    const lineOf = (i) => `tasks/${keys[i]}`;
    const chips = Array.map(ts, (t) => measure(String(t.score), fonts.small));
    const cw = Math.max(em, Number.ReducerMax.combineAll(Array.map(chips, (c) => c.box.width))) + 2 * grid;
    const chh = K.lineHeight(fonts.small) + grid;
    const band = 4 * step + (stacked ? cw : chh);
    // Names and actors at their own width first; every card takes the widest, from 8 em to the look's wrap.
    const texts = Array.map(ts, (t) => [t.name, Array.join(t.actors ?? [], ", ")]);
    const natural = Array.map(texts, ([n = "", a = ""]) => [measure(n, fonts.name), measure(a, fonts.small)]);
    const room1 = room === undefined || !stacked ? Infinity : room - 2 * margin - gap.x - band - 2 * px;
    const widest = Math.max(8 * em, Number.ReducerMax.combineAll(Array.map(natural.flat(), (t) => t.box.width)));
    const W = Math.max(6 * em, Math.min(m.label.wrap * em, room1, widest));
    const words = Array.map(natural, (row, i) => Array.map(row, (t, j) => (t.box.width <= W ? t : measure(texts[i]?.[j] ?? "", t.font, W))));
    const tall = (i, [n, a] = words[i] ?? []) => (n?.box.height ?? 0) + (texts[i]?.[1] ? grid + (a?.box.height ?? 0) : 0);
    const colW = W + 2 * px;
    const ch = Math.max(0, Number.ReducerMax.combineAll(Array.map(ts, (_, i) => tall(i)))) + 2 * py;
    const runs = Array.map(K.runs(Array.map(ts, (t) => t.section)), (r) => {
        const span = stacked ? colW + gap.x + band : r.at.length * (colW + gap.x) - gap.x;
        const own = Array.findFirst(sections, (s) => s.id === r.section);
        const name = Option.match(own, { onNone: () => r.section, onSome: (s) => s.name });
        return { ...r, own, name: measure(name, fonts.name, span - 2 * px) };
    });
    const sh = Math.max(0, Number.ReducerMax.combineAll(Array.map(runs, (r) => r.name.box.height + 2 * py)));
    const [tracks, items] = tracksOf({ stacked, lineOf, gap }, [ts, runs], [colW, ch, sh, band]);
    // A section drawn in runs is named by each.
    const names = K.namer("journey", [
        ...Array.map(ts, (t, i) => ["tasks", keys[i] ?? "", t, lineOf(i)]),
        ...Array.map(runs, (r) => ["sections", r.section, Option.getOrUndefined(r.own), r.line])
    ]);
    const { solved, problems } = K.solve(tracks, items, context.settings.rules ?? [], { type: "journey", names, em });
    const X = (l) => margin + (solved.lines.x.get(l) ?? 0);
    const at = K.boxOf(solved, margin, top);
    // A task's colour is its section's, by the section's place; with no sections, each task's own.
    const ink = (i, s = ts[i]?.section) => Option.match(s === undefined
        ? sections.length === 0 ? Option.some(i) : Option.none()
        : Array.findFirstIndex(sections, (x) => x.id === s), { onNone: () => "border", onSome: (k) => `categorical.${k % 8}` });
    for (const r of runs) {
        const xs = Array.map(r.at, (i) => X(lineOf(i)));
        const [u, v] = stacked
            ? [X("tasks") - colW / 2, X("mood") + band / 2]
            : [Number.ReducerMin.combineAll(xs) - colW / 2, Number.ReducerMax.combineAll(xs) + colW / 2];
        const [, y] = at(r.line);
        const paint = { fill: "subtle", stroke: ink(-1, r.section), strokeWidth: m.stroke.emphasis };
        board.marks.push(D.rect(`${r.line}/box`, "group", `sections/${r.section}`, [u, y, v - u, sh], paint, m.radius.node));
        board.marks.push(K.text(r.line, `sections/${r.section}`, "label", r.name, [(u + v) / 2, y + py], "text", "middle"));
    }
    const path = [];
    // Each task's card, its name and actors, and its score's chip, high for a good score (stacked: right).
    Array.forEach(words, ([name, who], i) => {
        const part = lineOf(i);
        const [x, y] = at(part);
        const [bx, by] = at(`${part}/score`);
        const c = chips[i] ?? chips[0];
        const paint = { fill: "surface", stroke: ink(i), strokeWidth: m.stroke.emphasis };
        board.marks.push(D.rect(`${part}/box`, "node", part, [x, y, colW, ch], paint, m.radius.node));
        if (name !== undefined) {
            board.marks.push(K.text(part, part, "label", name, [x + colW / 2, y + py], "text", "middle"));
        }
        if (who !== undefined && texts[i]?.[1]) {
            board.marks.push(K.text(`${part}/actors`, part, "label", who, [x + colW / 2, y + ch - py - who.box.height], "text2", "middle"));
        }
        const s = Number.clamp(ts[i]?.score ?? 3, { minimum: 1, maximum: 5 });
        const [cx, cy] = stacked
            ? [bx + cw / 2 + (s - 1) * step, y + ch / 2]
            : [x + colW / 2, by + chh / 2 + (5 - s) * step];
        path.push(cx, cy);
        const ring = {
            fill: "surface",
            stroke: s >= 4 ? "accentLine" : s <= 2 ? "danger" : "border",
            strokeWidth: m.stroke.emphasis
        };
        board.marks.push(D.rect(`${part}/score/box`, "decoration", part, [cx - cw / 2, cy - chh / 2, cw, chh], ring, chh / 2));
        if (c !== undefined) {
            board.marks.push(K.text(`${part}/score`, part, "label", c, [cx, cy - c.box.height / 2], "text", "middle"));
        }
    });
    if (ts.length > 1) {
        board.under.push(D.path("line", "edge", undefined, D.poly(path), { stroke: "edge", strokeWidth: m.stroke.edge }));
    }
    const size = [Math.max(solved.width, title?.box.width ?? 0) + 2 * margin, top + solved.height + margin];
    const desc = model.description ?? describe(model);
    return Kernel.done(K.finish("journey", context, size, D.layered(board), model, desc, problems, K.boxesOf(solved, margin, top)));
};
/** A section with no tasks, and a score outside 1 to 5 (drawn at the nearer end). */
const lint = (model) => {
    const keys = Part.keysOf(model.tasks, { key: "tasks", id: "id" });
    return [
        ...K.unused(model.sections, model.tasks),
        ...Array.flatMap(model.tasks, (t, i) => {
            if (Number.between(t.score, { minimum: 1, maximum: 5 }))
                return [];
            const at = Part.pointer(["tasks", keys[i] ?? String(i), "score"]);
            const fix = [{ op: "replace", path: at, value: t.score < 1 ? 1 : 5 }];
            return [Problem.make("journey/score", at, `${t.name} scores ${t.score}, outside 1 to 5`, { fix })];
        })
    ];
};
/** Alt text: the title, the counts, the scores and the actors. */
export const describe = (model) => {
    const scores = Array.map(model.tasks, (t) => t.score);
    const actors = Array.dedupe(Array.flatMap(model.tasks, (t) => t.actors ?? []));
    const sections = model.sections?.length ?? 0;
    const range = scores.length === 0
        ? ""
        : `, scored ${Number.ReducerMin.combineAll(scores)} to ${Number.ReducerMax.combineAll(scores)} of 5`;
    return D.says({
        title: model.title,
        kind: "user journey",
        counts: [[model.tasks.length, "task", "tasks"]],
        within: sections > 0 ? [sections, "section", "sections"] : undefined,
        detail: `${range}${actors.length === 0 ? "" : `, with ${D.listed(actors)}`}`,
        items: Array.map(model.tasks, (t) => t.name)
    });
};
/** Across, then down; neither has anything to tighten. */
export const forms = /*#__PURE__*/ K.wideNarrow();
/** None: a journey lays out on tracks. */
export const engines = [];
/** The Schema-free members, the lint with them: `Diagram.draw(drawable)` draws with them. */
export const drawable = { name: "journey", describe, drawing, forms, engines, lint: [lint] };
