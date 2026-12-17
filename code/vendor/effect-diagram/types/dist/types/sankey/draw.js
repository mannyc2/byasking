import * as Chart from "@effect-diagram/core/kit/Chart";
import * as D from "@effect-diagram/core/kit/Draw";
import * as Kernel from "@effect-diagram/doc/Kernel";
import * as Part from "@effect-diagram/doc/Part";
import * as Problem from "@effect-diagram/doc/Problem";
import * as Scene from "@effect-diagram/scene/Scene";
import * as Array from "effect/Array";
import * as JsonPointer from "effect/JsonPointer";
import * as Number from "effect/Number";
import { layout } from "./layout.js";
const LINKS = ["source", "target", "gradient"];
const LINK_COLL = { key: "links", id: "id", ends: ["source", "target"] };
/** Where a band's middle runs at `x`: its cubic's x is eased 1.5t - 1.5t² + t³ and its y 3t² - 2t³ (Newton on t). */
const middle = (b, x) => {
    // pattern-exception: PAT-04 — for every x a band is sampled at, in every label spot tried (bench: corpus draw 1.110 with effect/Number on this and the other per-call paths, 0.977 native, A/A 1.004)
    // oxlint-disable-next-line effecttsgo/prefer-effect-number
    const u = Math.min(1, Math.max(0, (x - b.x0) / (b.x1 - b.x0)));
    let t = u;
    for (let k = 0; k < 6; k++)
        t -= (t * t * t - 1.5 * t * t + 1.5 * t - u) / (3 * t * t - 3 * t + 1.5);
    return b.sy + (b.ty - b.sy) * t * t * (3 - 2 * t);
};
/** Whether a band covers any of a box: its middle is monotonic, so its ends over the box's span bound it. */
const covers = (b, r) => {
    const a = Math.max(r.x, b.x0);
    const c = Math.min(r.x + r.width, b.x1);
    if (a >= c || Math.max(b.sy, b.ty) + b.half <= r.y || Math.min(b.sy, b.ty) - b.half >= r.y + r.height)
        return false;
    const ya = middle(b, a);
    const yc = middle(b, c);
    return Math.min(ya, yc) - b.half < r.y + r.height && Math.max(ya, yc) + b.half > r.y;
};
const keysOf = (links) => Part.keysOf(links, LINK_COLL);
/** A node on a loop of flows (a node into itself is said apart), or undefined. */
const loopOf = (model) => {
    const next = new Map();
    for (const l of model.links) {
        if (l.source === l.target)
            continue;
        const targets = next.get(l.source);
        if (targets === undefined)
            next.set(l.source, [l.target]);
        else
            targets.push(l.target);
    }
    const state = new Map();
    const visit = (v) => {
        if (state.get(v) !== undefined)
            return state.get(v) === 1 ? v : undefined;
        state.set(v, 1);
        for (const w of next.get(v) ?? []) {
            const hit = visit(w);
            if (hit !== undefined)
                return hit;
        }
        state.set(v, 2);
        return undefined;
    };
    for (const n of model.nodes) {
        const hit = visit(n.name);
        if (hit !== undefined)
            return hit;
    }
    return undefined;
};
const valueOf = (model, v) => `${model.prefix ?? ""}${Chart.formatNumber(v)}${model.suffix ?? ""}`;
/** Alt text: the title, the kind, and each flow. */
export const describe = (model) => D.says({
    title: model.title,
    kind: "Sankey diagram",
    counts: [[model.nodes.length, "node", "nodes"], [model.links.length, "flow", "flows"]],
    items: Array.map(model.links, (l) => `${l.source} to ${l.target} ${valueOf(model, l.value)}`),
    most: Infinity
});
export const lint = [
    (model) => model.links.length === 0
        ? Chart.warn("sankey/empty", "/links", "the diagram has no links to draw")
        : Array.every(model.links, (l) => l.value === 0)
            ? Chart.warn("sankey/zero", "/links", "every flow is 0, so no band has a thickness")
            : [],
    (model) => {
        const keys = keysOf(model.links);
        const self = Array.flatMap(model.links, (l, i) => l.source === l.target
            ? Chart.warn("sankey/self", `/links/${JsonPointer.escapeToken(keys[i] ?? "")}`, `${l.source} flows into itself; it has no column`)
            : []);
        const loop = self.length > 0 ? undefined : loopOf(model);
        return loop === undefined
            ? self
            : Chart.warn("sankey/cycle", "/links", `${loop} is on a loop of flows; the bands into the loop are drawn thin`);
    },
    (model) => [
        ...Array.flatMap(model.nodes, (n) => n.color === undefined || Chart.cssColor(n.color) !== undefined
            ? []
            : Chart.warn("sankey/color", `/nodes/${JsonPointer.escapeToken(n.name)}/color`, `${n.color} is not a CSS colour; the look's is drawn`)),
        ...(model.linkColor === undefined || LINKS.includes(model.linkColor) ||
            Chart.cssColor(model.linkColor) !== undefined
            ? []
            : Chart.warn("sankey/color", "/linkColor", `${model.linkColor} is neither source, target, gradient nor a colour`))
    ]
];
/** Places bars in `chartW` × `chartH` and dodges node labels clear of bands, bars, and earlier labels. */
const buildPlot = ({ model, flows, measure, font, line, g }, [chartW, chartH, lo, hi]) => {
    const gap = 1.5 * g;
    const nodeWidth = Math.min(model.nodeWidth ?? 10, 200, chartW);
    const placed = layout(model.nodes.length, flows, {
        width: chartW,
        height: chartH,
        nodeWidth,
        nodePadding: Math.min(model.nodePadding ?? 12, 200),
        labelHeight: line,
        alignment: model.alignment ?? "justify"
    });
    const bars = Array.map(placed.nodes, (p) => ({ x: p.x, y: p.y, width: nodeWidth, height: Math.max(p.height, 1) }));
    const bands = Array.flatMap(placed.links, (l, k) => {
        const s = placed.nodes[flows[k]?.source ?? 0];
        const t = placed.nodes[flows[k]?.target ?? 0];
        const x0 = (s?.x ?? 0) + nodeWidth;
        const x1 = t?.x ?? 0;
        return x1 > x0 ? [{ x0, x1, sy: l.sourceY, ty: l.targetY, half: Math.max(l.thickness, 1) / 2 }] : [];
    });
    const left = Number.ReducerMin.combineAll(Array.map(placed.nodes, (p) => p.x));
    const right = Number.ReducerMax.combineAll(Array.map(placed.nodes, (p) => p.x));
    const taken = [];
    const labels = Array.map(placed.nodes, (p, i) => {
        const name = model.nodes[i]?.name ?? "";
        const text = model.showValues === false ? name : `${name} ${valueOf(model, p.value)}`;
        const least = Chart.widest(measure, font, text);
        const boxOf = (room) => measure({ text, font, maxWidth: Math.max(least, room) });
        const box = boxOf(chartW / 2);
        const edge = p.x <= left ? false : p.x >= right ? true : undefined;
        const room = edge === true ? hi - p.x - nodeWidth - gap : p.x - gap - lo;
        const outer = edge === undefined ? box : boxOf(globalThis.Number.isFinite(room) ? room : chartW / 2);
        const out = edge ?? p.x >= chartW / 2;
        const beside = (after, dy, t) => ({
            x: after ? p.x + nodeWidth + gap : p.x - gap - t.width,
            y: p.y + p.height / 2 - t.height / 2 + dy,
            width: t.width,
            height: t.height,
            box: t
        });
        const reach = Math.max(4, Math.floor(p.height / line));
        const dys = Array.map([0, ...globalThis.Array.from({ length: reach }, (_, k) => [-(k + 1), k + 1]).flat()], (k) => (k * line) / 2);
        const top = p.y - g - box.height;
        const foot = p.y + Math.max(p.height, 1) + g;
        const xs = [p.x + nodeWidth / 2 - box.width / 2, p.x, p.x + nodeWidth - box.width];
        const spots = [
            ...Array.map(dys, (dy) => beside(out, dy, outer)),
            ...Array.map(dys, (dy) => beside(!out, dy, box)),
            ...Array.flatMap([top, foot], (y) => Array.map(xs, (x) => ({ x, y, width: box.width, height: box.height, box })))
        ];
        // pattern-exception: PAT-04 — a spot's cost, for every spot tried for every node's label (bench: sankey draw 1.053 with Effect's filter here, 1.020 native)
        /* oxlint-disable effecttsgo/prefer-effect-array */
        const cost = (b) => (b.y >= -line && b.y + b.height <= chartH + line && b.x >= lo && b.x + b.width <= hi ? 0 : 1e6) +
            1e4 * taken.filter((t) => D.hits(b, t, gap)).length +
            100 * bars.filter((t, j) => j !== i && D.hits(b, t, gap)).length +
            bands.filter((d) => covers(d, { x: b.x - g / 2, y: b.y, width: b.width + g, height: b.height })).length;
        /* oxlint-enable effecttsgo/prefer-effect-array */
        const [spot, low] = D.cheapest(spots, cost, beside(out, 0, outer));
        taken.push(spot);
        return { box: spot.box, spot, covered: low % 1e4 > 0 };
    });
    const extent = [...bars, ...taken];
    return {
        chartW,
        nodeWidth,
        placed,
        labels,
        minX: Math.min(0, Number.ReducerMin.combineAll(Array.map(extent, (b) => b.x))),
        minY: Math.min(0, Number.ReducerMin.combineAll(Array.map(extent, (b) => b.y))),
        maxX: Math.max(chartW, Number.ReducerMax.combineAll(Array.map(extent, (b) => b.x + b.width))),
        maxY: Math.max(chartH, Number.ReducerMax.combineAll(Array.map(extent, (b) => b.y + b.height)))
    };
};
const paintSankey = ({ model, flows, keys, font, g, style, ink }, { nodeWidth, placed, labels }, [ox, oy], titleMark) => {
    const series = ink.series(Array.map(model.nodes, () => "bar"));
    const colours = Array.map(model.nodes, (n, i) => Chart.colourOf("bar", style(`nodes/${n.name}`, "node"), n.color, series[i]?.colour));
    const fixed = model.linkColor && !LINKS.includes(model.linkColor) ? Chart.cssColor(model.linkColor) : undefined;
    const board = D.board();
    if (titleMark)
        board.marks.push(titleMark);
    Array.forEach(placed.links, (p, k) => {
        const l = model.links[k];
        const f = flows[k];
        if (l === undefined || f === undefined)
            return;
        const key = keys[k] ?? "";
        const part = `links/${keys[k] ?? ""}`;
        const st = style(part, "edge");
        if (st.hidden === true)
            return;
        const colour = Chart.colourOf("bar", st, fixed, colours[model.linkColor === "target" ? f.target : f.source]);
        const half = Math.max(p.thickness, 1) / 2;
        const x0 = ox + (placed.nodes[f.source]?.x ?? 0) + nodeWidth;
        const x1 = ox + (placed.nodes[f.target]?.x ?? 0);
        const sy = oy + p.sourceY;
        const ty = oy + p.targetY;
        const mid = (x0 + x1) / 2;
        const points = [x0, sy - half, mid, sy - half, mid, ty - half, x1, ty - half];
        D.lines(points, x1, ty + half);
        points.push(mid, ty + half, mid, sy + half, x0, sy + half);
        const mk = Chart.path(part, "edge", Scene.cubicOutline([{ points, closed: true }]), { fill: colour, opacity: 0.4 }, {
            part,
            key,
            row: k
        });
        board.marks.push({ ...mk, label: `${l.source} to ${l.target}: ${valueOf(model, l.value)}` });
    });
    Array.forEach(placed.nodes, (p, i) => {
        const n = model.nodes[i];
        const label = labels[i];
        if (n === undefined || label === undefined || style(`nodes/${n.name}`, "node").hidden === true)
            return;
        const tags = { part: `nodes/${n.name}`, key: n.name, row: i };
        const bar = { x: ox + p.x, y: oy + p.y, width: nodeWidth, height: Math.max(p.height, 1) };
        const mk = Chart.rect(tags.part, "node", bar, { fill: colours[i] ?? "accent" }, tags, Math.min(2, bar.height / 2));
        board.marks.push({ ...mk, label: `${n.name}: ${valueOf(model, p.value)}` });
        const at = { x: ox + label.spot.x, y: oy + label.spot.y, width: label.box.width, height: label.box.height };
        if (label.covered) {
            const msg = `${n.name}'s label has no spot clear of the bands and bars`;
            board.problems.push(Problem.make("overlap", `/nodes/${JsonPointer.escapeToken(n.name)}`, msg));
        }
        if (model.outlined === true)
            board.over.push(Chart.halo(`${tags.part}.halo`, at, g / 2, tags));
        board.over.push(Chart.text(`${tags.part}.label`, label.box, font, { x: at.x, top: at.y }, tags));
    });
    return { marks: D.layered(board), problems: board.problems };
};
export const drawing = (model, context) => {
    const { look, measure, settings } = context;
    const m = look.metrics;
    const style = context.style;
    const ink = Chart.paints(look);
    const keys = keysOf(model.links);
    const g = m.space.grid;
    const parts = [
        ...Array.map(model.nodes, (n) => ({ collection: "nodes", key: n.name, element: n })),
        ...Array.map(model.links, (l, i) => ({ collection: "links", key: keys[i] ?? "", element: l }))
    ];
    const rules = Chart.rules(settings, parts, "sankey", ["Size", "Nudge"]);
    const size = Chart.sizeRule(rules, "sankey", "a sankey sizes the chart (targets: [\"sankey\"])");
    const held = (v, d) => Number.clamp(v ?? d, { minimum: 1, maximum: 10000 });
    const [natW, natH] = size === undefined
        ? [held(model.width, 600), held(model.height, 400)]
        : [rules.hold(size, size.width ?? 600, [1, 10000]), rules.hold(size, size.height ?? 400, [1, 10000])];
    const moved = Chart.nudges(rules, m.type.body.size);
    const font = D.fontOf(m, "caption");
    const { width: room, margin } = Chart.room(context, "sankey", natW + 2 * m.space.margin.wide);
    const title = D.heading(measure, m, model.title, margin, room - 2 * margin, 0);
    const index = new Map(Array.map(model.nodes, (n, i) => [n.name, i]));
    const flows = Array.map(model.links, (l) => ({
        source: index.get(l.source) ?? 0,
        target: index.get(l.target) ?? 0,
        value: l.value
    }));
    const line = measure({ text: "Ag", font }).height;
    const avail = room - 2 * margin;
    const ctx = { model, flows, keys, measure, font, line, g, style, ink };
    const first = buildPlot(ctx, [
        Number.clamp(avail, { minimum: 16 * g, maximum: Math.max(16 * g, natW) }),
        natH,
        -Infinity,
        Infinity
    ]);
    const left = -first.minX;
    const right = first.maxX - first.chartW;
    const w = Math.max(avail / 2, avail - left - right);
    const spare = Math.max(0, avail - w);
    const span = Math.max(1, left + right);
    const built = first.maxX - first.minX <= avail
        ? first
        : buildPlot(ctx, [
            w,
            natH * Math.min(3, (first.maxX - first.minX) / avail),
            (-spare * left) / span,
            w + (spare * right) / span
        ]);
    const head = title === undefined ? 0 : title.box.height + 3 * g;
    const painted = paintSankey(ctx, built, [margin - built.minX, margin + head - built.minY], title?.mark);
    return Kernel.done(Chart.finish({
        env: context,
        type: "sankey",
        width: Math.max(built.maxX - built.minX + 2 * margin, title === undefined ? 0 : title.box.width + 2 * margin),
        height: built.maxY - built.minY + head + 2 * margin,
        marks: Chart.applyNudges(painted.marks, moved),
        title: model.title,
        description: model.description ?? describe(model),
        layout: rules.problems,
        problems: painted.problems
    }));
};
/** One form: the chart gives up width to its room. */
export const forms = [{ name: "flow", settings: () => ({}), tight: false }];
/** How its parts are keyed, which a page with no catalog cannot guess. */
const collections = [{ key: "nodes", id: "name" }, { key: "links", ends: ["source", "target"] }];
/** The Schema-free members: `Diagram.draw(drawable)` draws a Sankey diagram; `index.ts` builds the type from them. */
export const drawable = {
    name: "sankey",
    describe,
    drawing,
    forms,
    engines: [],
    lint,
    collections
};
