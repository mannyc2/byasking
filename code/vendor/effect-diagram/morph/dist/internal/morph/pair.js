/**
 * Pairing two scenes' marks for a transition: first the pieces a split names with their whole, then by id, part, key
 * (text by its words) and data row in the order `match` gives, and by nearness within a role when it asks. A mark
 * pairs only with one it can turn into: a shape with any shape, any other mark with one of its own kind; and, when a
 * transition asks, only with one of its `Kind` (the reduced form's: where a mark stands, and what it draws there).
 * Every match but nearness looks pairs up by key, the kind's key in it, so pairing takes time in proportion to the
 * marks.
 */
import * as Scene from "@effect-diagram/scene/Scene";
import * as Array from "effect/Array";
import { isShape } from "./marks.js";
const centre = (m) => {
    const b = Scene.bounds([m]);
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};
const compatible = (a, b) => (isShape(a) ? isShape(b) : a._tag === b._tag);
const keyOf = (kind) => (m) => {
    const k = kind === "part" ? m.part : kind === "key" ? m.key : m.row;
    return kind === "id" ? m.id : k === undefined ? undefined : `${m.role}\u0000${k}`;
};
/** The order marks pair in unless `match` gives one. */
const DEFAULT = ["id", "part", "key", "row"];
const sameWords = (m) => (m._tag === "Text" && m.key ? `${m.key}\u0000${Array.join(m.lines, "\n")}` : undefined);
/** The pairs (with each target's index), the targets left unpaired (entering) and the sources (leaving). */
export const pair = (from, to, options, kind) => {
    const pairs = [];
    const usedFrom = new Uint8Array(from.length);
    const usedTo = new Uint8Array(to.length);
    const link = (i, j) => {
        const a = from[i];
        const b = to[j];
        if (a !== undefined && b !== undefined)
            pairs.push([a, b, j]);
        usedFrom[i] = usedTo[j] = 1;
    };
    // Each mark's kind, worked out once: a kind is the part of every key a mark is looked up by.
    const [kf, kt] = kind === undefined ? [undefined, undefined] : [Array.map(from, kind.of), Array.map(to, kind.of)];
    const allows = (i, j) => {
        const a = from[i];
        const b = to[j];
        return a !== undefined && b !== undefined && compatible(a, b) &&
            (kind === undefined || (kf?.[i] !== undefined && kf[i] === kt?.[j] && kind.alike(a, b)));
    };
    const kinded = (k, kinds, i) => k === undefined || kinds === undefined ? k : kinds[i] === undefined ? undefined : `${k}\u0001${kinds[i]}`;
    const fits = (i, j) => !usedTo[j] && allows(i, j);
    const named = (marks, names) => Array.flatMap(marks, (m, i) => (names.includes(m.id) || (m.part !== undefined && names.includes(m.part)) ? [i] : []));
    for (const { pieces, whole } of options.splits ?? []) {
        const wf = named(from, [whole])[0];
        const wt = named(to, [whole])[0];
        if (wf !== undefined) {
            for (const j of named(to, pieces))
                if (fits(wf, j))
                    link(wf, j);
        }
        if (wt !== undefined) {
            for (const i of named(from, pieces))
                if (!usedFrom[i] && allows(i, wt))
                    link(i, wt);
        }
    }
    const byKey = (key) => {
        // The targets waiting under each key, in order, with how many at the front are taken.
        const waiting = new Map();
        Array.forEach(to, (m, j) => {
            const k = usedTo[j] ? undefined : kinded(key(m), kt, j);
            if (k === undefined)
                return;
            const w = waiting.get(k);
            if (w === undefined)
                waiting.set(k, { js: [j], taken: 0 });
            else
                w.js.push(j);
        });
        Array.forEach(from, (m, i) => {
            const k = usedFrom[i] ? undefined : kinded(key(m), kf, i);
            const w = k === undefined ? undefined : waiting.get(k);
            if (w === undefined)
                return;
            while (w.taken < w.js.length && usedTo[w.js[w.taken] ?? 0])
                w.taken++;
            for (let c = w.taken; c < w.js.length; c++) {
                const j = w.js[c] ?? 0;
                if (fits(i, j))
                    return link(i, j);
            }
        });
    };
    const nearest = () => Array.forEach(from, (m, i) => {
        const c = centre(m);
        const best = { j: -1, d: Infinity };
        Array.forEach(to, (n, j) => {
            const q = centre(n);
            const d = n.role === m.role && fits(i, j) ? (q.x - c.x) ** 2 + (q.y - c.y) ** 2 : Infinity;
            if (d < best.d) {
                best.j = j;
                best.d = d;
            }
        });
        if (!usedFrom[i] && best.j >= 0)
            link(i, best.j);
    });
    const match = options.match;
    if (typeof match === "function")
        byKey(match);
    for (const kind of typeof match === "function" ? [] : match === undefined ? DEFAULT : Array.ensure(match)) {
        if (kind === "key")
            byKey(sameWords);
        if (kind === "near")
            nearest();
        else
            byKey(keyOf(kind));
    }
    return {
        pairs,
        entering: Array.flatMap(to, (_, j) => (usedTo[j] ? [] : [j])),
        leaving: Array.filter(from, (_, i) => !usedFrom[i])
    };
};
