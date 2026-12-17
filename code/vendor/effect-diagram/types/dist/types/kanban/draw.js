import * as D from "@effect-diagram/core/kit/Draw";
import * as K from "@effect-diagram/core/kit/Order";
import * as Kernel from "@effect-diagram/doc/Kernel";
import * as Part from "@effect-diagram/doc/Part";
import * as Problem from "@effect-diagram/doc/Problem";
import * as Array from "effect/Array";
import * as Number from "effect/Number";
import * as String from "effect/String";
import { placesIn } from "./places.js";
const metaOf = (c) => Array.filter([c.ticket, c.assigned, c.priority], (t) => t !== undefined && t !== "");
/** Whether the measured lines hold more than the text: a hyphen where a word was broken. */
const broken = (text, m) => String.replace(Array.join(m.box.lines, ""), /\s/g, "").length > String.replace(text, /\s/g, "").length;
/**
 * A card at `[x, y]`, `w` wide: its box, a stripe at its left for its priority (danger for a high one, the accent for
 * a low one), its words, then its ticket, assignee and priority under them.
 */
const cardMarks = (m, [part, d, s], [x, y, w], [grid, px, py]) => {
    const paint = { fill: "surface", stroke: "border", strokeWidth: m.stroke.border };
    const stripe = /high/i.test(d.priority ?? "") ? "danger" : /low/i.test(d.priority ?? "") ? "accentLine" : undefined;
    const meta = s.meta === undefined
        ? []
        : [K.text(`${part}/meta`, part, "label", s.meta, [x + px, y + py + s.words.box.height + grid], "text2")];
    return [
        D.rect(`${part}/box`, "node", part, [x, y, w, s.height], paint, m.radius.bar),
        ...(stripe === undefined
            ? []
            : [D.rect(`${part}/priority`, "decoration", part, [x, y, grid, s.height], { fill: stripe })]),
        K.text(part, part, "label", s.words, [x + px, y + py]),
        ...meta
    ];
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
    const gap = { x: 3 * grid, y: 3 * grid };
    const fonts = { head: D.fontOf(m, "body", { weight: 600 }), card: D.fontOf(m, "body"), meta: D.fontOf(m, "caption") };
    const em = fonts.head.size;
    const cols = model.columns;
    const cards = model.cards;
    const measure = K.measurer(context.measure);
    const [title, top] = K.heading(measure, m, model.title, [margin, room], board.marks);
    const keys = Part.keysOf(cards, { key: "cards", id: "id" });
    const W = stacked && room !== undefined
        ? Number.clamp(room - 2 * (margin + grid + px), {
            minimum: 6 * em,
            maximum: Math.max(6 * em, 2 * m.label.wrap * em)
        })
        : 12 * em;
    const colW = W + 2 * px;
    const lineOf = (id) => `columns/${id}`;
    const problems = new globalThis.Array();
    const heads = Array.map(cols, (c) => measure(c.name, fonts.head, W));
    const hh = Math.max(0, Number.ReducerMax.combineAll(Array.map(heads, (h) => h.box.height))) + 2 * py;
    const shown = Array.map(cards, (c, i) => {
        const words = measure(c.name, fonts.card, W);
        const parts = metaOf(c);
        // The ticket, the assignee and the priority on one line, or each on its own: a name is not broken at a dot.
        const one = parts.length === 0 ? undefined : measure(Array.join(parts, " · "), fonts.meta);
        const meta = one === undefined || one.box.width <= W ? one : measure(Array.join(parts, " ·\n"), fonts.meta, W);
        if (broken(c.name, words)) {
            const at = Part.pointer(["cards", keys[i] ?? globalThis.String(i), "name"]);
            problems.push(Problem.make("wrapped", at, `a word of ${c.name} is broken with a hyphen to fit ${Math.round(W)} px`));
        }
        return { words, meta, height: words.box.height + (meta === undefined ? 0 : grid + meta.box.height) + 2 * py };
    });
    const items = [];
    for (const c of cols) {
        const height = Array.reduce(cards, 0, (a, d, i) => (d.column === c.id ? a + (shown[i]?.height ?? 0) + 2 * grid : a));
        const [x, y] = stacked
            ? [{ on: "board" }, { on: lineOf(c.id), side: "after" }]
            : [{ on: lineOf(c.id) }, { on: "heads", side: "after" }];
        items.push({ id: lineOf(c.id), x, y, width: colW, height: hh + (stacked ? height : 0) });
        if (!stacked)
            items.push({ id: `${lineOf(c.id)}/cards`, x, y: { on: "cards", side: "after" }, width: colW, height });
    }
    const names = K.namer("kanban", Array.map(cols, (c) => ["columns", c.id, c, lineOf(c.id)]));
    const tracks = stacked
        ? { x: ["board"], y: Array.map(cols, (c) => lineOf(c.id)), gap }
        : { x: Array.map(cols, (c) => lineOf(c.id)), y: ["heads", "cards"], gap: { x: gap.x, y: 0 } };
    const solve = K.solve(tracks, items, context.settings.rules ?? [], { type: "kanban", names, em });
    const at = K.boxOf(solve.solved, margin, top);
    const bottom = top + solve.solved.height;
    for (const [j, c] of cols.entries()) {
        const [x, y, , h] = at(lineOf(c.id));
        const lane = [x - grid, y - grid, colW + 2 * grid, (stacked ? h : bottom - y) + 2 * grid];
        board.under.push(D.rect(`${lineOf(c.id)}/lane`, "lane", lineOf(c.id), lane, { fill: "subtle" }, m.radius.group));
        const head = heads[j];
        if (head !== undefined)
            board.marks.push(K.text(lineOf(c.id), lineOf(c.id), "label", head, [x + px, y + py]));
        let cy = stacked ? y + hh : at(`${lineOf(c.id)}/cards`)[1] + 2 * grid;
        for (const i of placesIn(cards, c.id)) {
            const d = cards[i];
            const s = shown[i];
            if (d === undefined || s === undefined)
                continue;
            board.marks.push(...cardMarks(m, [`cards/${keys[i]}`, d, s], [x, cy, colW], [grid, px, py]));
            cy += s.height + 2 * grid;
        }
    }
    const width = Math.max(solve.solved.width + 2 * grid, title?.box.width ?? 0) + 2 * margin;
    const desc = model.description ?? describe(model);
    const all = [...solve.problems, ...problems];
    const size = [width, bottom + 2 * grid + margin];
    return Kernel.done(K.finish("kanban", context, size, D.layered(board), model, desc, all, K.boxesOf(solve.solved, margin, top)));
};
/** Alt text: the title, the counts, the columns with how many cards each. */
export const describe = (model) => D.says({
    title: model.title,
    kind: "kanban board",
    counts: [[model.cards.length, "card", "cards"]],
    within: [model.columns.length, "column", "columns"],
    items: Array.map(model.columns, (c) => `${c.name} ${Array.countBy(model.cards, (d) => d.column === c.id)}`)
});
/**
 * What the wide form needs, before a card is measured: the columns across as the drawing solves them (their one
 * width), the title, and the smallest text it draws. Unknown (0) under layout rules or a direction down the page.
 */
const wide = (model, context) => {
    const m = context.look.metrics;
    const room = context.width;
    const { rules = [], direction } = context.settings;
    if (rules.length > 0 || direction === "TB")
        return { width: 0, smallestText: 0 };
    const margin = D.marginOf(m, room, true);
    const grid = m.space.grid;
    const cols = model.columns;
    const [title] = K.heading(K.measurer(context.measure), m, model.title, [margin, room], []);
    const lineOf = (id) => `columns/${id}`;
    const colW = 12 * D.fontOf(m, "body", { weight: 600 }).size + 6 * grid;
    const items = Array.flatMap(cols, (c) => Array.map([lineOf(c.id), `${lineOf(c.id)}/cards`], (id, k) => ({
        id,
        x: { on: lineOf(c.id) },
        y: { on: k === 0 ? "heads" : "cards", side: "after" },
        width: colW,
        height: 0
    })));
    const tracks = { x: Array.map(cols, (c) => lineOf(c.id)), y: ["heads", "cards"], gap: { x: 3 * grid, y: 0 } };
    const { solved } = K.solve(tracks, items, [], { type: "kanban" });
    // The sizes of the texts it draws with a character on a line: the title, the names, and the cards' details.
    const has = (t) => /[^\n]/.test(t);
    const drawn = Array.filter(model.cards, (d) => Array.some(cols, (c) => c.id === d.column));
    const sizes = [
        ...(title !== undefined && Array.some(title.box.lines, (l) => l !== "") ? [title.font.size] : []),
        ...(Array.some(cols, (c) => has(c.name)) || Array.some(drawn, (d) => has(d.name))
            ? [D.fontOf(m, "body").size]
            : []),
        ...(Array.some(drawn, (d) => has(Array.join(metaOf(d), " · "))) ? [D.fontOf(m, "caption").size] : [])
    ];
    // As the scene rounds it.
    const width = Math.ceil(Math.max(solved.width + 2 * grid, title?.box.width ?? 0) + 2 * margin);
    return { width, smallestText: sizes.length === 0 ? 0 : Number.ReducerMin.combineAll(sizes) };
};
/** Across, then down; neither has anything to tighten. */
export const forms = /*#__PURE__*/ K.wideNarrow(wide);
/** None: a board lays out on tracks. */
export const engines = [];
/** The Schema-free members: `Diagram.draw(drawable)` draws with them. */
export const drawable = { name: "kanban", describe, drawing, forms, engines };
