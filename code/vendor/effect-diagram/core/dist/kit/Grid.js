import * as Array from "effect/Array";
import * as Number from "effect/Number";
/** A part for a grid, across `span` columns (one by default), not yet sized or placed. */
export const item = (key, grid, fill, span = 1) => ({
    key,
    grid,
    fill,
    span,
    col: 0,
    row: 0,
    w: 0,
    h: 0
});
/** The passes `fitTracks` takes before it shares what is left evenly. */
const PASSES = 8;
/**
 * Column widths for parts across `span` columns from `col` (each `w` wide, `gap` between columns), as a bounded
 * fixpoint: each column as wide as its widest one-column part, then each spanning part's shortfall shared among the
 * columns it spans in proportion to their widths (evenly among columns of no width), repeated until no part falls
 * short or `PASSES` run out, when each part's shortfall is shared evenly: widths only grow, so a part that fits keeps
 * fitting, and the last pass leaves none short. Says how many passes it took.
 */
export const fitTracks = (C, items, gap) => {
    const widths = globalThis.Array.from({ length: C }, () => 0);
    for (const it of items)
        if (it.span === 1)
            widths[it.col] = Math.max(widths[it.col] ?? 0, it.w);
    const spanning = Array.filter(items, (it) => it.span > 1);
    const short = (it) => {
        let have = (it.span - 1) * gap;
        for (let c = it.col; c < it.col + it.span; c++)
            have += widths[c] ?? 0;
        return it.w - have;
    };
    for (let pass = 1; pass <= PASSES; pass++) {
        let changed = false;
        for (const it of spanning) {
            const need = short(it);
            if (!(need > 1e-9))
                continue;
            changed = true;
            let total = 0;
            for (let c = it.col; c < it.col + it.span; c++)
                total += widths[c] ?? 0;
            for (let c = it.col; c < it.col + it.span; c++) {
                widths[c] = (widths[c] ?? 0) + (total > 0 ? (need * (widths[c] ?? 0)) / total : need / it.span);
            }
        }
        if (!changed)
            return { widths, passes: pass };
    }
    for (const it of spanning) {
        const need = short(it);
        if (need > 0) {
            for (let c = it.col; c < it.col + it.span; c++)
                widths[c] = (widths[c] ?? 0) + need / it.span;
        }
    }
    return { widths, passes: PASSES + 1 };
};
/**
 * Each part's cells as a pin at their middle, and its size when it fills them: for the manual engine only. `kids` are
 * each grid's parts by its key (`""` the top), `columns` each grid's columns (absent, all in one row); with `stretch`, a
 * grid's columns and rows grow to fill the cells it is in. `gaps` are the room between columns and between rows
 * (absent, the node spacing).
 */
export const arrange = (kids, columns, stretch, p, [gap, down] = [p.spacing.node, p.spacing.node], tracks = "equal") => {
    if (p.picked.engine.name !== "manual")
        return {};
    const size = new Map(Array.map(p.nodes, (n) => [n.key, [n.w, n.h]]));
    const box = new Map(Array.map(p.graph.groups, (g) => [g.id, g]));
    const room = (key) => {
        const g = box.get(key);
        return [g?.padding ?? 0, g?.label === undefined ? 0 : g.label.height + 4, g?.label?.width ?? 0];
    };
    const grids = new Map();
    const natural = (c, seen) => {
        const items = kids.get(c) ?? [];
        for (const it of items) {
            if (it.grid && !seen.has(it.key)) {
                const inner = natural(it.key, new Set(seen).add(it.key));
                const [pad, cap, wide] = room(it.key);
                it.w = Math.max(inner.w, wide) + 2 * pad;
                it.h = inner.h + 2 * pad + cap;
            }
            else
                [it.w, it.h] = size.get(it.key) ?? [0, 0];
        }
        const C = Math.max(1, columns.get(c) ?? Number.sumAll(Array.map(items, (it) => it.span)));
        let col = 0;
        let row = 0;
        for (const it of items) {
            it.span = Math.min(it.span, C);
            if (col + it.span > C) {
                col = 0;
                row = row + 1;
            }
            it.col = col;
            it.row = row;
            col = col + it.span;
        }
        const share = Math.max(0, Number.ReducerMax.combineAll(Array.map(items, (it) => (it.w - (it.span - 1) * gap) / it.span)));
        const colW = tracks === "fit"
            ? fitTracks(C, items, gap).widths
            : globalThis.Array.from({ length: C }, () => share);
        const rowH = items.length === 0 ? [] : globalThis.Array.from({ length: row + 1 }, () => 0);
        for (const it of items)
            rowH[it.row] = Math.max(rowH[it.row] ?? 0, it.h);
        const h = Number.sumAll(rowH) + Math.max(0, rowH.length - 1) * down;
        const grid = { C, colW, rowH, w: (tracks === "fit" ? Number.sumAll(colW) : C * share) + (C - 1) * gap, h };
        grids.set(c, grid);
        return grid;
    };
    const sizes = new Map();
    const rules = [];
    const place = (c, x0, y0, W, H) => {
        const g = grids.get(c);
        if (g === undefined)
            return;
        // Stretched, equal columns take the cell's width shared evenly when that is more; fitted tracks each take an even
        // share of the room beyond the grid's own width. Equal columns are placed by multiplying, as they always were.
        const equal = tracks === "equal";
        const one = equal ? Math.max(g.colW[0] ?? 0, stretch ? (W - (g.C - 1) * gap) / g.C : 0) : 0;
        const grow = !equal && stretch ? Math.max(0, W - g.w) / g.C : 0;
        const colW = equal ? Array.map(g.colW, () => one) : Array.map(g.colW, (w) => w + grow);
        const lefts = Array.map(Array.scan(colW, 0, (a, b) => a + b + gap), (l) => x0 + l);
        const xOf = (col) => (equal ? x0 + col * (one + gap) : lefts[col] ?? x0);
        const wOf = (col, span) => equal
            ? span * one + (span - 1) * gap
            : (lefts[col + span] ?? x0 + Number.sumAll(colW) + g.C * gap) - gap - xOf(col);
        const extra = !stretch || g.rowH.length === 0 ? 0 : Math.max(0, H - g.h) / g.rowH.length;
        // Each row's top, from the running sum of the rows above it (one more, the foot, is never read).
        const tops = Array.map(Array.scan(g.rowH, 0, (a, b) => a + b + extra + down), (t) => y0 + t);
        for (const it of kids.get(c) ?? []) {
            const x = xOf(it.col);
            const y = tops[it.row] ?? y0;
            const w = wOf(it.col, it.span);
            const h = (g.rowH[it.row] ?? 0) + extra;
            if (it.grid) {
                const [pad, cap] = room(it.key);
                if (grids.has(it.key))
                    place(it.key, x + pad, y + pad + cap, w - 2 * pad, h - 2 * pad - cap);
                grids.delete(it.key);
            }
            else if (size.has(it.key)) {
                if (it.fill)
                    sizes.set(it.key, [w, h]);
                rules.push({ _tag: "Pin", part: it.key, x: x + w / 2, y: y + h / 2 });
            }
        }
    };
    const top = natural("", new Set());
    place("", 0, 0, top.w, top.h);
    return { sizes, rules };
};
