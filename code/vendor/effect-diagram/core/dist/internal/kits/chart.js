/**
 * The rest of the chart kit: a chart's room, a label's unbreakable pieces and its widest, numbers as people write
 * them, lint warnings, marks that carry their part, key and row, legends that wrap rather than drop, and the scene a
 * chart returns. Plain: no Effect, no Schema.
 */
import * as Problem from "@effect-diagram/doc/Problem";
import * as Scene from "@effect-diagram/scene/Scene";
import * as Array from "effect/Array";
import * as Number from "effect/Number";
import * as String from "effect/String";
import * as Compose from "./compose.js";
import { flowWrap } from "./dodge.js";
import * as D from "./draw.js";
/**
 * The drawing's width (the room, else `natural`, never past the look's max width for the type) and its margin:
 * phones and narrow columns (under 600 px) take the narrow margin (r11).
 */
export const room = (context, type, natural) => {
    const m = context.look.metrics;
    const width = Math.min(context.width ?? natural, m.maxWidth[type] ?? Infinity);
    return { width, margin: D.marginOf(m, width, true) };
};
/** The pieces a label never breaks inside: words, split after punctuation as wrapping does. */
export const pieces = (text) => {
    const words = Array.filter(String.split(text, /\s+/), (w) => w !== "");
    return Array.flatMap(words, (w) => String.split(w, /(?<=[-/–—_.:,;|])(?=\S)/));
};
/** The widest piece of a label: what a column must hold so no word breaks. */
export const widest = (measure, font, text) => Math.max(0, Number.ReducerMax.combineAll(Array.map(pieces(text), (p) => measure({ text: p, font }).width)));
/**
 * Numbers as people write them: thousands grouped, at most `digits` decimals, trailing zeros dropped (what
 * `toLocaleString("en-US", { maximumFractionDigits })` writes). Plain: a formatter per call took 84% of a pie's
 * draw (s4-9e), and the first `Intl.NumberFormat` of a process costs about 0.8 ms.
 */
export const formatNumber = (v, digits = 2) => {
    const shortest = globalThis.String(Math.abs(v));
    if (!globalThis.Number.isFinite(v) || String.includes(shortest, "e")) {
        return globalThis.Number.isFinite(v)
            ? v.toLocaleString("en-US", { maximumFractionDigits: digits })
            : globalThis.String(v);
    }
    // Round the shortest decimal that reads back as `v`, half away from zero, as ICU does (1.005 is 1.01, not 1).
    let [whole, part = ""] = String.split(shortest, ".");
    if (part.length > digits) {
        const up = (part[digits] ?? "") >= "5";
        part = String.slice(part, 0, digits);
        if (up) {
            // Add one in the last kept place: trailing nines carry into the whole number, which may grow a digit.
            let n = whole + part;
            let i = n.length - 1;
            while (i >= 0 && n[i] === "9")
                i--;
            n = i < 0
                ? `1${String.repeat("0", n.length)}`
                : `${String.slice(n, 0, i)}${globalThis.Number(n[i]) + 1}${String.repeat("0", n.length - i - 1)}`;
            whole = String.slice(n, 0, n.length - digits);
            part = String.slice(n, n.length - digits);
        }
    }
    while (String.endsWith(part, "0"))
        part = String.slice(part, 0, -1);
    const sign = v < 0 || Object.is(v, -0) ? "-" : "";
    const grouped = whole.length > 3 ? String.replace(whole, /\B(?=(\d{3})+(?!\d))/g, ",") : whole;
    return `${sign}${grouped}${part === "" ? "" : `.${part}`}`;
};
/** A share as a percentage: one decimal under 10%, none above; a share that rounds to 0.0% is `<0.1%`, never 0%. */
export const percent = (share) => share > 0 && share < 0.0005 ? "<0.1%" : `${formatNumber(share * 100, share < 0.1 ? 1 : 0)}%`;
/** A lint's warning at `at`, with the fix that puts `value` there when there is one. */
export const warn = (code, at, message, value) => [
    Problem.make(code, at, message, value === undefined ? {} : { fix: [{ op: "replace", path: at, value }] })
];
/** A list cut or padded to `n`. */
export const fitted = (list, n, fill) => [
    ...list.slice(0, n),
    ...globalThis.Array(Math.max(0, n - list.length)).fill(fill)
];
/** The tags a mark carries, the unset left out; most marks carry all three. */
const tags = (t) => t === undefined
    ? {}
    : t.part !== undefined && t.key !== undefined && t.row !== undefined && t.parts === undefined
        ? { part: t.part, key: t.key, row: t.row }
        : {
            ...(t.part === undefined ? {} : { part: t.part }),
            ...(t.key === undefined ? {} : { key: t.key }),
            ...(t.row === undefined ? {} : { row: t.row }),
            ...(t.parts === undefined ? {} : { parts: t.parts })
        };
/** A measured label: a `label` in `text` colour unless `at` says otherwise. */
export const text = (id, box, font, at, t) => ({
    ...D.text(id, undefined, at.role ?? "label", box, font, [at.x, at.top], at.fill, at.anchor),
    ...tags(t)
});
/**
 * An arc as cubics of at most a quarter turn, appended to `out` (which ends at the arc's start). Angles in radians
 * from twelve o'clock, clockwise.
 */
export const arc = (out, cx, cy, r, a0, a1) => {
    const n = Math.max(1, Math.ceil(Math.abs(a1 - a0) / (Math.PI / 2) - 1e-9));
    for (let i = 0; i < n; i++) {
        const s = a0 + ((a1 - a0) * i) / n;
        const e = a0 + ((a1 - a0) * (i + 1)) / n;
        const k = (4 / 3) * Math.tan((e - s) / 4) * r;
        const x0 = cx + Math.sin(s) * r;
        const y0 = cy - Math.cos(s) * r;
        const x3 = cx + Math.sin(e) * r;
        const y3 = cy - Math.cos(e) * r;
        out.push(x0 + k * Math.cos(s), y0 + k * Math.sin(s), x3 - k * Math.cos(e), y3 - k * Math.sin(e), x3, y3);
    }
    return out;
};
/** An outline as a mark. */
export const path = (id, role, o, paint, t) => ({
    ...D.path(id, role, undefined, [], paint),
    outline: o,
    ...tags(t)
});
/** A rectangle mark over a box; `radius` 0 is square. */
export const rect = (id, role, b, paint, t, radius = 0) => ({
    ...D.rect(id, role, undefined, [b.x, b.y, b.width, b.height], paint, radius),
    ...tags(t)
});
/** A polyline as an open outline of straight cubics. */
export const line = (id, role, xy, paint, t) => path(id, role, Scene.cubicOutline([{ points: D.poly(xy), closed: false }]), paint, t);
/** A circle mark, with optional tags and accessible `label`. */
export const circle = (id, role, [cx, cy, r], paint, t, label) => ({
    ...D.circle(id, role, undefined, cx, cy, r, paint),
    ...tags(t),
    ...(label === undefined ? {} : { label })
});
/** A canvas-coloured box under a label that crosses grid lines (r11). */
export const halo = (id, b, pad, t) => rect(id, "label", { ...b, x: b.x - pad, width: b.width + 2 * pad }, { fill: "canvas" }, t, pad);
/**
 * Places boxes along one axis, in order and `gap` apart, as near their wished starts as that allows (least squares,
 * by pooling adjacent violators): a crowd spreads both ways round where it wants to be.
 */
export const spread = (wish, size, gap) => {
    const offset = [];
    let sum = 0;
    for (const s of size) {
        offset[offset.length] = sum;
        sum = sum + s + gap;
    }
    const blocks = [];
    Array.forEach(wish, (w, i) => {
        blocks.push({ total: w - (offset[i] ?? 0), n: 1 });
        for (let b = blocks.length; b > 1; b = blocks.length) {
            const x = blocks[b - 2] ?? { total: 0, n: 1 };
            const y = blocks[b - 1] ?? { total: 0, n: 1 };
            if (x.total / x.n <= y.total / y.n)
                break;
            blocks.splice(b - 2, 2, { total: x.total + y.total, n: x.n + y.n });
        }
    });
    return Array.map(Array.flatMap(blocks, (b) => globalThis.Array.from({ length: b.n }, () => b.total / b.n)), (v, i) => v + (offset[i] ?? 0));
};
/** Where legend items go in rows from `x`, wrapping at `maxWidth`, and the height they take. Nothing is left out. */
export const legendFlow = (texts, at, m, measure) => {
    const font = D.fontOf(m, "caption");
    const g = m.space.grid;
    const flow = flowWrap(at.x, at.top, at.maxWidth, 5 * g, g);
    const out = Array.map(texts, (t) => {
        const box = measure({ text: t, font, maxWidth: Math.max(3 * g, at.maxWidth - 5 * g) });
        const [x, top] = flow.place(5 * g + box.width, box.height);
        return { x, top, box };
    });
    return { at: out, height: flow.bottom() - at.top };
};
/**
 * Legend marks: a swatch (a box, or a line for a line series) and the series' name for each item. A box whose series
 * is dashed is drawn as its dashed outline, so two series in one colour read apart.
 */
export const legend = (items, at, m, measure) => {
    const font = D.fontOf(m, "caption");
    const g = m.space.grid;
    const flow = legendFlow(Array.map(items, (i) => i.text), at, m, measure);
    const marks = [];
    Array.forEach(items, (it, i) => {
        const { x, top, box } = flow.at[i] ?? { x: 0, top: 0, box: measure({ text: "", font }) };
        const mid = top + m.type.caption.line / 2;
        if (it.swatch === "box") {
            const { fill, dash } = it.paint;
            const paint = dash === undefined ? it.paint : { fill: "none", stroke: fill, strokeWidth: m.stroke.emphasis, dash };
            marks.push(rect(`${it.id}.swatch`, "legend", { x, y: mid - g, width: 3 * g, height: 2 * g }, paint, it, 2));
        }
        else {
            const stroke = it.paint.stroke ?? it.paint.fill;
            const paint = { stroke, strokeWidth: m.stroke.emphasis, ...(it.paint.dash ? { dash: it.paint.dash } : {}) };
            marks.push(line(`${it.id}.swatch`, "legend", [x, mid, x + 3 * g, mid], paint, it));
        }
        marks.push(text(`${it.id}.text`, box, font, { x: x + 5 * g, top, role: "legend", fill: "text2" }, it));
    });
    return { marks, height: flow.height };
};
/**
 * The scene a chart returns: rule problems on `layout`, what the drawing moved on `fit`; fitting fills the rest. Its
 * marks compile through the public `Visual` (kit `compose`), each part a node at its box (`boxes`, a plot's frame).
 */
export const finish = (o) => {
    const base = Scene.empty(Math.ceil(o.width), Math.ceil(o.height));
    return {
        ...base,
        type: o.type,
        marks: Compose.compose(o.type, o.marks, o.env, o.boxes),
        title: o.title ?? "",
        description: o.description,
        engine: o.type,
        layout: o.layout,
        points: o.points ?? {},
        palette: o.palette ?? base.palette,
        fit: { ...base.fit, problems: o.problems }
    };
};
const union = (ds) => {
    const all = Array.flatMap(ds, (d) => (d === undefined ? [] : [d]));
    return all.length === 0
        ? undefined
        : [
            Number.ReducerMin.combineAll(Array.map(all, (d) => d[0])),
            Number.ReducerMax.combineAll(Array.map(all, (d) => d[1]))
        ];
};
/**
 * Siblings' domains as `resolve` asks: on a shared axis every sibling with a domain there gets the union of them
 * all; on an independent one each keeps its own. A sibling with no domain on an axis gets none there either.
 */
export const resolveDomains = (siblings, resolve) => {
    const shared = (axis) => (resolve?.scale?.[axis] ?? "shared") === "shared";
    const x = union(Array.map(siblings, (s) => s.x));
    const y = union(Array.map(siblings, (s) => s.y));
    return Array.map(siblings, (s) => ({
        x: s.x === undefined ? undefined : shared("x") ? x : s.x,
        y: s.y === undefined ? undefined : shared("y") ? y : s.y
    }));
};
/**
 * An axis and its plot settled together, a bounded fixpoint: ticks for a first room, the axis as wide as their
 * widest label, the plot's room what that axis leaves (`roomFor`), then ticks again for that room, at most `passes`
 * times (default 2), stopping as soon as the room holds. Ticks depend on the room and the room on the ticks' labels,
 * so a single pass can leave ticks made for a plot the axis then narrowed or stretched.
 */
export const settleAxis = (o) => {
    const most = Math.max(1, o.passes ?? 2);
    let room = o.room;
    let ticks = o.ticks(o.room);
    let passes = 1;
    let next = o.roomFor(ticks);
    while (Math.abs(next - room) >= 0.01 && passes < most) {
        room = next;
        ticks = o.ticks(next);
        passes = passes + 1;
        next = o.roomFor(ticks);
    }
    return { room: next, ticks, passes };
};
