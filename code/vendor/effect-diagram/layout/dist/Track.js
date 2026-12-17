/**
 * Tracks: named lines on each axis, the one local layout relation. Items sit on a line or span between two; the
 * distance between neighbouring lines is the least that fits every item (a longest path over the lines). Sequence
 * lifelines and message rows, gantt rows, kanban columns, timeline periods, journey stages, ER attribute rows and
 * table columns are all tracks, honouring `Order`, `Size`, `Gap` and `Nudge`; others come back as `unhonored`.
 *
 * @since 1.0.0
 */
import * as Array from "effect/Array";
import { clampSize, resize } from "./internal/layout/place.js";
const safeGap = (g) => (Number.isFinite(g) && g > 0 ? g : 0);
const hasSpan = (span, lines) => "on" in span ? lines.has(span.on) : lines.has(span.from) && lines.has(span.to);
/** Positions for one axis: each line as far along as its neighbours' reaches and the spans across it need. */
const place = (lines, gap, items, extra) => {
    const index = new Map(Array.map(lines, (name, i) => [name, i]));
    const n = lines.length;
    const before = new Float64Array(n);
    const after = new Float64Array(n);
    const reach = (i, b, a) => {
        before[i] = Math.max(before[i] ?? 0, b);
        after[i] = Math.max(after[i] ?? 0, a);
    };
    const spans = [...extra];
    for (const [span, w] of items) {
        if ("on" in span) {
            const i = index.get(span.on);
            const g = (span.gap ?? 0) + w;
            const [b, a] = span.side === "before" ? [g, 0] : span.side === "after" ? [0, g] : [w / 2, w / 2];
            if (i !== undefined)
                reach(i, b, a);
            continue;
        }
        const i = index.get(span.from);
        const j = index.get(span.to);
        if (i === undefined || j === undefined)
            continue;
        if (i === j)
            reach(i, w / 2, w / 2);
        else
            spans.push({ a: Math.min(i, j), b: Math.max(i, j), w });
    }
    const pos = new Float64Array(n);
    for (let j = 0; j < n; j++)
        pos[j] = (pos[j - 1] ?? 0) + (after[j - 1] ?? 0) + (before[j] ?? 0) + (j && gap);
    Array.forEach(spans.sort((p, q) => p.b - q.b || q.a - p.a), (s) => {
        const short = s.w - ((pos[s.b] ?? 0) - (pos[s.a] ?? 0));
        if (short <= 0)
            return;
        for (let k = s.a + 1; k < n; k++)
            pos[k] = (pos[k] ?? 0) + (short * Math.min(k - s.a, s.b - s.a)) / (s.b - s.a);
    });
    return { pos, index, size: (pos[n - 1] ?? 0) + (after[n - 1] ?? 0) };
};
/** Where an item's box starts on one axis, and how long it is. */
const extent = (span, w, pos, index) => {
    if ("on" in span) {
        const i = index.get(span.on);
        if (i === undefined)
            return undefined;
        const p = pos[i] ?? 0;
        const g = span.gap ?? 0;
        return [span.side === "after" ? p + g : span.side === "before" ? p - g - w : p - w / 2, w];
    }
    const i = index.get(span.from);
    const j = index.get(span.to);
    if (i === undefined || j === undefined)
        return undefined;
    const pi = pos[i] ?? 0;
    const pj = pos[j] ?? 0;
    if (i === j)
        return [pi - w / 2, w];
    const a = Math.min(pi, pj);
    const b = Math.max(pi, pj);
    const align = span.align;
    return [
        align === "center" ? (a + b - w) / 2 : align === "end" ? b - w : a,
        align === "stretch" ? Math.max(w, b - a) : w
    ];
};
const finiteOr = (v, scale = 1, fallback = 0) => v !== undefined && Number.isFinite(v) ? v * scale : fallback;
/** Solves tracks with 2-pass `Order` before `Gap`. Plain; linear in items and lines plus crossed spans. */
export const solve = (tracks, items, rules = [], options = {}) => {
    const names = options.names ?? ((t) => ("length" in t ? t : t.ids ?? []));
    const em = finiteOr(options.em, 1, 16);
    const flow = options.flow ?? "x";
    const unhonored = [];
    const unmet = [];
    const axes = { x: [...new Set(tracks.x)], y: [...new Set(tracks.y)] };
    const lineSet = { x: new Set(axes.x), y: new Set(axes.y) };
    const placedIds = new Set(Array.map(Array.filter(items, (it) => hasSpan(it.x, lineSet.x) && hasSpan(it.y, lineSet.y)), (it) => it.id));
    const sized = new Map();
    const needs = { x: [], y: [] };
    const nudges = [];
    // Pass 1: resolve all `Order` rules before `Gap` reads numeric line indices.
    Array.forEach(rules, (rule, index) => {
        if (rule._tag !== "Order" || rule.by !== undefined)
            return;
        const named = names(rule.targets);
        const which = rule.axis === undefined
            ? ["x", "y"]
            : [rule.axis === "flow" ? flow : flow === "x" ? "y" : "x"];
        let used = false;
        for (const axis of which) {
            const wanted = [...new Set(Array.filter(named, (n) => lineSet[axis].has(n)))];
            if (wanted.length < 2)
                continue;
            const pick = new Set(wanted);
            let k = 0;
            axes[axis] = Array.map(axes[axis], (n) => (pick.has(n) ? wanted[k++] ?? n : n));
            used = true;
        }
        if (!used)
            unmet.push({ rule, index });
    });
    // Pass 2: Size (merged), Gap (against final line order), Nudge (deduped), and unhonored rules.
    Array.forEach(rules, (rule, index) => {
        if (rule._tag === "Order" && rule.by === undefined)
            return;
        const named = "targets" in rule ? names(rule.targets) : [];
        const entry = { rule, index };
        if (rule._tag === "Size") {
            const hit = [...new Set(Array.filter(named, (n) => placedIds.has(n)))];
            if (hit.length === 0)
                unmet.push(entry);
            for (const n of hit)
                sized.set(n, [...(sized.get(n) ?? []), rule]);
        }
        else if (rule._tag === "Gap") {
            const list = axes[rule.axis];
            const at = (id) => list.indexOf(names([id])[0] ?? id);
            const a = at(rule.from);
            const b = at(rule.to);
            if (a < 0 || b <= a || !Number.isFinite(rule.min) || rule.min < 0)
                unmet.push(entry);
            else
                needs[rule.axis].push({ a, b, w: rule.min });
        }
        else if (rule._tag === "Nudge") {
            const hit = [...new Set(Array.filter(named, (n) => placedIds.has(n) || lineSet.x.has(n) || lineSet.y.has(n)))];
            if (hit.length === 0)
                unmet.push(entry);
            else
                nudges.push({ names: hit, dx: finiteOr(rule.dx, em), dy: finiteOr(rule.dy, em) });
        }
        else
            unhonored.push(entry);
    });
    unmet.sort((p, q) => p.index - q.index);
    // Each item's `Size` rules in turn, as the engines apply them (`resize`: a later rule wins, a height over an aspect).
    const dims = Array.map(items, (item) => {
        const natural = { width: clampSize(item.width), height: clampSize(item.height) };
        const size = Array.reduce(sized.get(item.id) ?? [], natural, (at, rule) => resize(rule, at));
        return [size.width, size.height];
    });
    const X = place(axes.x, safeGap(tracks.gap.x), Array.map(items, (it, i) => [it.x, dims[i]?.[0] ?? 0]), needs.x);
    const Y = place(axes.y, safeGap(tracks.gap.y), Array.map(items, (it, i) => [it.y, dims[i]?.[1] ?? 0]), needs.y);
    const itemShift = new Map();
    for (const { dx, dy, names: hit } of nudges) {
        for (const name of hit) {
            const ix = X.index.get(name);
            const iy = Y.index.get(name);
            if (ix !== undefined)
                X.pos[ix] = (X.pos[ix] ?? 0) + dx;
            if (iy !== undefined)
                Y.pos[iy] = (Y.pos[iy] ?? 0) + dy;
            if ((ix === undefined || iy === undefined) && placedIds.has(name)) {
                const cur = itemShift.get(name) ?? [0, 0];
                if (ix === undefined)
                    cur[0] += dx;
                if (iy === undefined)
                    cur[1] += dy;
                itemShift.set(name, cur);
            }
        }
    }
    const boxes = new Map();
    Array.forEach(items, (it, i) => {
        const [w, h] = dims[i] ?? [0, 0];
        const ex = extent(it.x, w, X.pos, X.index);
        const ey = extent(it.y, h, Y.pos, Y.index);
        if (ex === undefined || ey === undefined)
            return;
        const sh = itemShift.get(it.id);
        boxes.set(it.id, { x: ex[0] + (sh?.[0] ?? 0), y: ey[0] + (sh?.[1] ?? 0), width: ex[1], height: ey[1] });
    });
    let width = X.size;
    let height = Y.size;
    if (nudges.length > 0) {
        width = Math.max(0, ...X.pos);
        height = Math.max(0, ...Y.pos);
        for (const b of boxes.values()) {
            width = Math.max(width, b.x + b.width);
            height = Math.max(height, b.y + b.height);
        }
    }
    const lineMap = (axis, pos) => new Map(Array.map(axes[axis], (n, i) => [n, pos[i] ?? 0]));
    return { lines: { x: lineMap("x", X.pos), y: lineMap("y", Y.pos) }, boxes, width, height, unhonored, unmet };
};
