import { says } from "@effect-diagram/core/kit/Draw";
import * as Kit from "@effect-diagram/core/kit/Graph";
import * as Cells from "@effect-diagram/core/kit/Grid";
import * as Part from "@effect-diagram/doc/Part";
import * as Layout from "@effect-diagram/layout/Layout";
import * as Array from "effect/Array";
import * as JsonPointer from "effect/JsonPointer";
import * as Number from "effect/Number";
const BLOCKS = { key: "blocks", id: "id" };
/** Shapes that keep their own size in the middle of their cells. */
const KEEP = ["circle", "dbl-circ", "diamond"];
/**
 * A broad arrow in a unit box: a bar along each axis it points on, a head at each end it points to; an upright bar is
 * broader, so its words fit without the arrow growing flat.
 */
const arrow = (points) => {
    const has = (w, both) => points.includes(w) || points.includes(both);
    const bar = (start, end, flip) => {
        const [t, k] = flip ? [0.15, 0.3] : [0.25, 0.35];
        const pts = [
            ...(start ? [0, 0.5, k, 0, k, t] : [0, t]),
            ...(end ? [1 - k, t, 1 - k, 0, 1, 0.5, 1 - k, 1, 1 - k, 1 - t] : [1, t, 1, 1 - t]),
            ...(start ? [k, 1 - t, k, 1] : [0, 1 - t])
        ];
        const at = (k) => `${pts[k + (flip ? 1 : 0)] ?? 0} ${pts[k + (flip ? 0 : 1)] ?? 0}`;
        return `M${Array.join(globalThis.Array.from({ length: pts.length / 2 }, (_, k) => at(k * 2)), "L")}Z`;
    };
    const left = has("left", "x");
    const right = has("right", "x");
    const up = has("up", "y");
    const down = has("down", "y");
    const across = left || right || !(up || down);
    return `${across ? bar(left, right || !left, false) : ""}${up || down ? bar(up, down, true) : ""}`;
};
/** Alt text: the title, the counts, and the first blocks. */
export const describe = (model) => {
    const shown = Array.filter(model.blocks, (b) => b.kind !== "space");
    return says({
        title: model.title,
        kind: "block diagram",
        counts: [[shown.length, "block", "blocks"], [model.edges.length, "edge", "edges"]],
        items: Array.flatMap(shown, (b) => {
            const name = b.label ?? b.id;
            return name === undefined || name === "" ? [] : [name];
        })
    });
};
export const drawing = (model, context) => {
    const problems = [];
    const keys = Part.keysOf(model.blocks, BLOCKS);
    const keyOf = new Map();
    Array.forEach(model.blocks, (b, i) => b.id !== undefined && b.kind !== "space" && keyOf.set(b.id, `blocks/${keys[i] ?? ""}`));
    const groups = new Set(Array.flatMap(model.blocks, (b, i) => (b.kind === "group" ? [`blocks/${keys[i] ?? ""}`] : [])));
    const inside = (b, key) => {
        const at = b.parent === undefined ? undefined : keyOf.get(b.parent);
        return at !== undefined && at !== key && groups.has(at) ? at : undefined;
    };
    const shapes = {};
    const nodes = [];
    const boxes = [];
    const kids = new Map([["", []]]);
    const columns = new Map([["", model.columns]]);
    Array.forEach(model.blocks, (b, i) => {
        const key = `blocks/${keys[i] ?? ""}`;
        const group = inside(b, key);
        const list = kids.get(group ?? "") ?? kids.set(group ?? "", []).get(group ?? "");
        const fill = b.points === undefined && !KEEP.includes(b.shape);
        list?.push(Cells.item(key, b.kind === "group", fill, Number.clamp(b.span ?? 1, { minimum: 1, maximum: 1000 })));
        if (b.kind === "space")
            return;
        if (b.id === undefined)
            return Kit.omit(problems, `/${key}`, `a ${b.kind ?? "block"} without an id is not drawn`);
        const part = { key, id: b.id, element: b };
        if (b.kind === "group") {
            columns.set(key, b.columns);
            return void boxes.push({ ...part, label: b.label, parent: group });
        }
        let shape = b.shape ?? "box";
        if (b.points !== undefined) {
            shape = `arrow-${Array.join([...b.points].sort(), "-")}`;
            shapes[shape] ??= { path: arrow(b.points) };
        }
        nodes.push({ ...part, label: b.label ?? b.id, shape, group });
    });
    const edgeKeys = Part.keysOf(model.edges, Kit.EDGES);
    const edges = Array.flatMap(model.edges, (e, i) => {
        const key = `edges/${edgeKeys[i] ?? ""}`;
        const from = keyOf.get(e.from);
        const to = keyOf.get(e.to);
        if (from === undefined || to === undefined) {
            return (Kit.omit(problems, `/${key}`, `the edge's end ${from === undefined ? e.from : e.to} is no block`), []);
        }
        const { label, line = "solid", head = "arrow", tail = "none" } = e;
        return [{ key, id: edgeKeys[i] ?? "", element: e, from, to, label, line, head, tail }];
    });
    const spec = {
        type: "block",
        title: model.title,
        description: model.description ?? describe(model),
        nodes,
        edges,
        groups: boxes,
        shapes,
        problems
    };
    return Kit.draw(spec, context, (p) => Cells.arrange(kids, columns, true, p));
};
/**
 * Each grid's columns cut to `to` of what they are (all its blocks' spans, when unset), as a restatement: a patch of
 * `columns` per grid that changes, which fitting reports as `form-changed`. Blocks keep their order, row by row.
 */
const fewer = (to) => (model) => {
    const spans = new Map();
    for (const b of model.blocks)
        spans.set(b.parent ?? "", (spans.get(b.parent ?? "") ?? 0) + (b.span ?? 1));
    const cut = (path, set, grid) => {
        const was = set ?? spans.get(grid) ?? 1;
        const now = to(set ?? spans.get(grid) ?? 1);
        return now < was ? [{ op: set === undefined ? "add" : "replace", path, value: now }] : [];
    };
    return [
        ...cut("/columns", model.columns, ""),
        ...Array.flatMap(model.blocks, (b) => b.kind === "group" && b.id !== undefined
            ? cut(`/blocks/${JsonPointer.escapeToken(b.id)}/columns`, b.columns, b.id)
            : [])
    ];
};
/** `cells`, `narrow` (line labels as numbered notes), then each grid at half its columns, then at one. */
export const forms = [
    { name: "cells", settings: () => ({ engine: "manual" }) },
    { name: "narrow", settings: () => ({ engine: "manual", edgeLabels: "notes" }) },
    {
        name: "halved",
        settings: () => ({ engine: "manual", edgeLabels: "notes" }),
        restate: /*#__PURE__*/ fewer((c) => Math.ceil(c / 2))
    },
    {
        name: "stacked",
        settings: () => ({ engine: "manual", edgeLabels: "notes" }),
        restate: /*#__PURE__*/ fewer(() => 1)
    }
];
/** The manual engine first (each block at its cell), then layered and grid. */
export const engines = [Layout.manual, Layout.layered, Layout.grid];
/** The Schema-free members: `Diagram.draw(drawable)` draws with them; `index.ts` builds the type from them. */
export const drawable = {
    name: "block",
    describe,
    drawing,
    forms,
    engines,
    draws: Kit.DRAWS
};
