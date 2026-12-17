import * as D from "@effect-diagram/core/kit/Draw";
import * as Kit from "@effect-diagram/core/kit/Graph";
import { kidsOf } from "@effect-diagram/core/kit/Tree";
import * as Kernel from "@effect-diagram/doc/Kernel";
import * as Problem from "@effect-diagram/doc/Problem";
import * as Layout from "@effect-diagram/layout/Layout";
import * as Array from "effect/Array";
import * as String from "effect/String";
import * as Struct from "effect/Struct";
/**
 * Directories bold; a highlighted entry on the accent's tint, its outline and its guide in `accentLine`, the accent's
 * colour for lines (3:1 on the tint and the canvas, light and dark). Under the author's rules.
 */
const DIRECTORY = { weight: 600 };
const HIGHLIGHT = {
    fill: "accentTint",
    stroke: "accentLine"
};
const lit = (e) => String.split(e.class ?? "", /\s+/).includes("highlight");
/** Alt text: the counts, then the tree as an indented list. */
export const describe = (model) => {
    const kids = kidsOf(model.entries);
    const dirs = Array.countBy(model.entries, (e) => e.kind === "directory");
    const lines = [];
    const visit = (e, depth) => {
        const note = e.note === undefined ? "" : `: ${e.note}`;
        lines.push(`${String.repeat("  ", depth)}- ${e.name ?? e.id}${e.kind === "directory" ? "/" : ""}${note}`);
        for (const c of kids.get(e.id) ?? [])
            visit(c, depth + 1);
    };
    for (const e of kids.get(undefined) ?? [])
        visit(e, 0);
    return D.says({
        title: model.title,
        kind: "tree view",
        counts: [[model.entries.length - dirs, "file", "files"], [dirs, "directory", "directories"]],
        lines
    });
};
/**
 * Each note on its entry's row, in a column after the widest name, wrapped at `wide` and `margin` from the right;
 * icons said omitted.
 */
const finish = (scene, model, context, wide, margin) => {
    const rows = new Map();
    for (const m of scene.marks)
        if (m._tag === "Rect" && m.role === "node")
            rows.set(m.part, m);
    const right = Math.max(0, ...globalThis.Array.from(rows.values(), (r) => r.x + r.width));
    const x = right + 16;
    const font = { ...context.look.metrics.font, style: "italic" };
    let width = scene.width;
    const notes = [];
    for (const e of model.entries) {
        const r = rows.get(`entries/${e.id}`);
        if (e.note === undefined || r === undefined)
            continue;
        const box = context.measure({ text: e.note, font, maxWidth: wide });
        notes.push(D.text(`entries/${e.id}#note`, r.part, "note", box, font, [x, r.y + (r.height - box.height) / 2], "text2"));
        width = Math.max(width, x + box.width + margin);
    }
    const icons = Array.flatMap(model.entries, (e) => e.icon === undefined
        ? []
        : [Problem.make("omitted", `/entries/${e.id}/icon`, `${e.id}'s icon is kept, not drawn`)]);
    return {
        ...scene,
        width,
        marks: [...scene.marks, ...notes],
        fit: { ...scene.fit, problems: [...icons, ...scene.fit.problems] }
    };
};
export const drawing = (model, context) => {
    const kids = kidsOf(model.entries);
    const nodes = Array.map(model.entries, (e) => ({
        key: `entries/${e.id}`,
        id: e.id,
        element: e,
        label: e.name ?? e.id,
        shape: lit(e) ? "round" : "text"
    }));
    const edges = Array.flatMap(globalThis.Array.from(kids), ([p, list]) => p === undefined ? [] : Array.map(list, (e) => ({
        key: `lines/${e.id}`,
        part: `entries/${e.id}`,
        id: e.id,
        element: undefined,
        from: `entries/${p}`,
        to: `entries/${e.id}`,
        line: "solid",
        head: "none",
        tail: "none"
    })));
    const m = context.look.metrics;
    const look = {
        ...context.look,
        metrics: { ...m, space: { ...m.space, nodePadding: [2, 6] } }
    };
    const description = model.description ?? describe(model);
    const spec = { type: "treeView", title: model.title, description, nodes, edges, groups: [] };
    // Notes wrap in the room after the widest name, no narrower than 8 em, each row as tall as its note; every row is at
    // least 24 px across, to press (WCAG 2.5.8).
    let wide = Infinity;
    let margin = 0;
    const arrange = (p) => {
        // The widest name's right edge, as the outline indents each entry a rank further than its directory.
        const w = new Map(Array.map(p.nodes, (n) => [n.id, n.w]));
        const rank = p.spacing.rank;
        const font = { ...m.font, style: "italic" };
        const reach = (list, at) => Math.max(0, ...Array.map(list, (e) => Math.max(at + (w.get(e.id) ?? 0), reach(kids.get(e.id) ?? [], at + rank))));
        margin = p.margin;
        wide = Math.max(8 * m.font.size, (p.room ?? Infinity) - reach(kids.get(undefined) ?? [], 0) - 16 - 2 * margin);
        const h = (s) => (s === undefined ? 0 : context.measure({ text: s, font, maxWidth: wide }).height + 4);
        return { sizes: new Map(Array.map(model.entries, (e) => [`entries/${e.id}`, [24, h(e.note)]])) };
    };
    return Kernel.map(Kit.draw(spec, { ...context, look }, arrange), (scene) => finish(scene, model, context, wide, margin));
};
/** One form: rows, already tight, laid out once. */
export const forms = [
    { name: "rows", settings: () => ({ spacing: { node: 3, rank: 20 } }), tight: false }
];
/** The tree engine first (the default), then layered and manual, for a model that names one. */
export const engines = [Layout.tree, Layout.layered, Layout.manual];
export const drawable = {
    name: "treeView",
    describe,
    drawing,
    forms,
    engines,
    draws: Kit.DRAWS,
    styles: (model) => Array.flatMap(model.entries, (e) => {
        const own = { ...(e.kind === "directory" ? DIRECTORY : {}), ...(lit(e) ? HIGHLIGHT : {}) };
        return Struct.keys(own).length === 0 ? [] : [[`entries/${e.id}`, own]];
    })
};
