import { namer, solve } from "@effect-diagram/core/kit/Order";
import * as Problem from "@effect-diagram/doc/Problem";
import * as Layout from "@effect-diagram/layout/Layout";
import * as Array from "effect/Array";
import * as Number from "effect/Number";
import * as Option from "effect/Option";
import * as String from "effect/String";
import { BAR, BAR_MIN, BAR_STEP, BOX_PAD, emptyBoxes, first, FRAME_NEST, FRAME_TOP, isBlock, item, LABEL_GAP, NOTE_GAP, NOTE_OVER, SELF_W, START, walkSteps } from "./plan.js";
import { activation, begin, block, boxes, branch, close, heads, message, note, participants } from "./rows.js";
/** The author's rules: `Nudge` here (in em, after placement), the rest to the tracks with their targets named. */
const rules = (L) => {
    const { model, keys } = L;
    const names = namer("sequence", [
        ...Array.map(L.cols, (c) => ["participants", c.id, c.element, c.key]),
        ...Array.map(model.steps, (s, i) => ["steps", keys[i] ?? "", s, `steps/${keys[i]}`])
    ]);
    const nudges = new Map();
    const movable = new Set([
        ...Array.map(L.cols, (c) => c.key),
        ...Array.map(L.messages, (p) => p.key),
        ...Array.map(L.notes, (p) => p.key)
    ]);
    const kept = [];
    const index = [];
    for (const [i, r] of (L.context.settings.rules ?? []).entries()) {
        if (r._tag !== "Nudge") {
            kept.push(r._tag === "Size"
                ? { ...r, targets: Array.filter(names(r.targets), (n) => String.startsWith(n, "participants/")) }
                : r);
            index.push(i);
            continue;
        }
        const hit = Array.filter(names(r.targets), (n) => movable.has(n));
        if (hit.length === 0) {
            L.problems.push(Problem.removable("unmet", Layout.ruleAt(i), "the Nudge rule is not met: it names no participant, message or note"));
        }
        for (const n of hit) {
            const o = nudges.get(n) ?? { dx: 0, dy: 0 };
            nudges.set(n, { dx: o.dx + (r.dx ?? 0) * L.em, dy: o.dy + (r.dy ?? 0) * L.em });
        }
    }
    return { kept, index, names, nudges };
};
/** With `mirror`, each head again under the lifelines: a foot, for each participant not destroyed. */
const feetOf = (L) => {
    const feet = L.model.options?.mirror === true;
    for (const c of feet ? L.cols : []) {
        const y = { on: "end", side: "after", gap: -FRAME_TOP };
        if (c.destroyed === undefined) {
            L.items.push(item(`${c.key}.foot`, L.headSpan.get(c.key) ?? { on: c.key }, y, c.w, c.h));
        }
    }
    return feet;
};
/**
 * Each column at its line, moved by `shiftOf`: its head as the tracks size it (a Size rule's) and set, its words
 * centred in it, and its lifeline from under the head to `endY`.
 */
const placeCols = (L, solved, [shiftOf, nudges], [lifelines, endY]) => {
    const { margin } = L;
    for (const c of L.cols) {
        c.x = margin + (solved.lines.x.get(c.key) ?? 0) + shiftOf(c.key);
        const head = solved.boxes.get(c.key);
        // A Size rule gives a head its size; the head's words stay centred in it.
        c.w = head?.width ?? c.w;
        c.h = head?.height ?? c.h;
        c.left = head === undefined ? c.x - c.w / 2 : margin + head.x + shiftOf(c.key);
        c.top = (head === undefined ? lifelines - c.h : margin + head.y) + (nudges.get(c.key)?.dy ?? 0);
        c.lifeStart = c.top + c.h;
        c.lifeEnd = endY;
    }
};
/** Participant boxes round their heads as drawn (narrow sets its outer heads to one side of their lines), down to `bottom`. */
const placeBoxes = (L, top, bottom) => {
    for (const b of L.boxes) {
        b.x = b.first.left - BOX_PAD;
        b.w = b.last.left + b.last.w + BOX_PAD - b.x;
        const need = b.label === undefined ? 0 : b.label.box.width + 2 * BOX_PAD;
        b.x -= Math.max(0, need - b.w) / 2;
        b.w = Math.max(b.w, need);
        b.y = top;
        b.h = bottom + BOX_PAD - b.y;
    }
};
/** Solves the tracks and turns lines and boxes into scene positions. */
const place = (L) => {
    const { cols, margin, narrow } = L;
    const n = cols.length;
    const feet = feetOf(L);
    if (n === 0)
        L.items.push(item("empty", { on: first(L) }, { on: "lifelines" }, 0, 0));
    const r = rules(L);
    const tracks = {
        x: Array.map(cols, (c) => c.key),
        y: ["title", "boxes", "lifelines", ...L.rows, "end"],
        gap: { x: L.gapX, y: 0 }
    };
    const at = (k) => r.index[k] ?? -1;
    const { solved, problems } = solve(tracks, L.items, r.kept, { names: r.names, em: L.em, type: "sequence", at });
    L.problems.push(...problems);
    // Positions: margins, and in narrow the room's spare width spread between the lifelines.
    const spare = narrow && n > 1 ? Math.max(0, L.room - 2 * margin - solved.width) : 0;
    const shiftOf = (key) => Option.match(Array.findFirstIndex(cols, (c) => c.key === key), {
        onNone: () => 0,
        onSome: (i) => (n < 2 ? 0 : (spare * i) / (n - 1))
    }) + (r.nudges.get(key)?.dx ?? 0);
    const boxAt = (id) => solved.boxes.get(id);
    const yAt = (ref) => margin + (boxAt(ref.item)?.y ?? 0) + ref.dy;
    const lineY = (name) => margin + (solved.lines.y.get(name) ?? 0);
    const endY = lineY("end") - FRAME_TOP;
    placeCols(L, solved, [shiftOf, r.nudges], [lineY("lifelines"), endY]);
    for (const x of L.crosses)
        x.col.lifeEnd = Math.min(x.col.lifeEnd, yAt(x));
    for (const b of L.bars) {
        b.x = b.col.x - BAR / 2 + b.level * BAR_STEP;
        b.y0 = yAt(b.start);
        b.y1 = Math.max(b.y0 + BAR_MIN, b.end === undefined ? b.col.lifeEnd : yAt(b.end));
    }
    const W = narrow ? Math.max(L.room, solved.width + 2 * margin) : solved.width + 2 * margin;
    placeWords(L, W, boxAt, r.nudges);
    placeNotes(L, W, boxAt, r.nudges);
    placeFrames(L, W, lineY, (c) => shiftOf(c.key), boxAt);
    for (const key of Array.flatMap(L.frames, (f) => (f.w > 0 ? [] : [f.key, ...Array.map(f.dividers, (d) => d.key)]))) {
        L.problems.push(Problem.make("omitted", `/${key}`, `${String.slice(key, 6)} frames no participant; it is not drawn`));
    }
    const bottom = feet
        ? Math.max(endY, Number.ReducerMax.combineAll(Array.map(cols, (c) => (c.destroyed === undefined ? endY + c.h : 0))))
        : endY;
    placeBoxes(L, lineY("boxes"), bottom);
    const H = Math.max(bottom, Number.ReducerMax.combineAll(Array.map(L.frames, (f) => f.y + f.h)), Number.ReducerMax.combineAll(Array.map(L.notes, (p) => p.y + p.h))) + margin;
    const title = L.title === undefined ? undefined : { label: L.title, x: margin, y: margin };
    const width = Math.ceil(Math.max(W, L.title === undefined ? 0 : L.title.box.width + 2 * margin));
    return { ...L, feet, footTop: endY, title, width, height: Math.ceil(H) };
};
/**
 * Where each message's words sit. Wide: from the left lifeline (or as `options.align` asks). Narrow: from the sender
 * where the words fit the room from there, else as far toward it as they fit.
 */
const placeWords = (L, W, boxAt, nudges) => {
    const { margin, narrow, cols } = L;
    const align = L.model.options?.align ?? "left";
    const cutsAt = (lx, w, y0, y1) => Array.some(cols, (c) => c.x > lx - 1 && c.x < lx + w + 1) ||
        Array.some(L.bars, (b) => b.x < lx + w + 1 && b.x + BAR > lx - 1 && b.y0 < y1 && b.y1 > y0);
    for (const p of L.messages) {
        p.y = margin + (boxAt(p.key)?.y ?? 0) + p.lineDy;
        const xa = p.a.x;
        const xb = p.b.x;
        const self = p.a === p.b;
        const lw = p.label?.box.width ?? 0;
        const [lo, hi] = self ? [xa, xa + SELF_W + 2 * L.start + lw] : [Math.min(xa, xb), Math.max(xa, xb)];
        let lx = self || align === "left" ? lo + L.start : align === "center" ? (lo + hi - lw) / 2 : hi - L.start - lw;
        if (narrow)
            lx = Number.clamp(lx, { minimum: margin, maximum: Math.max(margin, W - margin - lw) });
        const nudge = nudges.get(p.key);
        p.labelX = lx + (nudge?.dx ?? 0);
        p.labelY = p.y - LABEL_GAP - (p.label?.box.height ?? 0) + (nudge?.dy ?? 0);
        p.crosses = p.label !== undefined && cutsAt(p.labelX, lw, p.labelY, p.labelY + p.label.box.height);
    }
};
/** Where each note sits: beside or over its participant, or across two; narrow keeps it in the room. */
const placeNotes = (L, W, boxAt, nudges) => {
    const { margin, narrow } = L;
    for (const p of L.notes) {
        p.y = margin + (boxAt(p.key)?.y ?? 0) + 4;
        const l = p.at.x - NOTE_OVER;
        const r = (p.and ?? p.at).x + NOTE_OVER;
        p.width = p.and === undefined ? p.w : Math.max(p.w, r - l);
        const beside = { left: p.at.x - NOTE_GAP - p.w, right: p.at.x + NOTE_GAP, over: p.at.x - p.w / 2 }[p.step.side];
        p.x = p.and === undefined ? beside : (l + r - p.width) / 2;
        if (narrow)
            p.x = Number.clamp(p.x, { minimum: margin, maximum: Math.max(margin, W - margin - p.width) });
        const nudge = nudges.get(p.key);
        p.x += nudge?.dx ?? 0;
        p.y += nudge?.dy ?? 0;
    }
};
/** Frames reach past their outer lifelines, over their messages' words and the frames inside; narrow keeps them in. */
const placeFrames = (L, W, lineY, shiftOf, boxAt) => {
    const { margin, narrow } = L;
    for (const f of L.frames) {
        const box = boxAt(f.key);
        const lo = f.min;
        const hi = f.max;
        if (box === undefined || lo === undefined || hi === undefined)
            continue;
        // The frame item spans its outer lifelines (centred on one when it holds one); pads reach past them.
        const x0 = Math.min(lo.x, margin + box.x + shiftOf(lo)) - f.pad;
        let x1 = Math.max(hi.x, margin + box.x + box.width + shiftOf(lo)) + f.pad;
        if (narrow && x1 - x0 < f.need)
            x1 = x0 + f.need;
        // Words of the messages inside stay inside (a self message's words reach right of its lifeline).
        for (const p of f.within)
            if (p.label !== undefined)
                x1 = Math.max(x1, p.labelX + p.label.box.width + START / 2);
        f.x = x0;
        f.w = x1 - x0;
        f.y = lineY(f.key) - FRAME_TOP;
        f.h = lineY(`${f.key}.end`) - FRAME_TOP - f.y;
        for (const d of f.dividers)
            d.y = lineY(d.key) - FRAME_TOP;
    }
    for (const f of [...L.frames].sort((a, b) => b.depth - a.depth)) {
        for (const g of f.inner) {
            if (g.w <= 0 || f.w <= 0)
                continue;
            const x0 = Math.min(f.x, g.x - FRAME_NEST);
            const x1 = Math.max(f.x + f.w, g.x + g.w + FRAME_NEST);
            f.x = x0;
            f.w = x1 - x0;
        }
    }
    for (const f of narrow ? L.frames : []) {
        const x0 = Math.max(margin / 2 + 4 * f.depth, f.x);
        const x1 = Math.min(W - margin / 2 - 4 * f.depth, f.x + f.w);
        f.x = x0;
        f.w = x1 - x0;
    }
};
const pass = (model, context, mode, wraps) => {
    const L = begin(model, context, mode, wraps);
    const people = participants(model, L.problems);
    L.problems.push(...emptyBoxes(model, people));
    heads(L, people);
    boxes(L);
    walkSteps(model.steps, L.keys, L.open, (f) => close(L, f), (s, i, key) => {
        if (s.type === "message")
            message(L, s, i, key);
        else if (s.type === "note")
            note(L, s, i, key);
        else if ("participant" in s)
            activation(L, s, i, key);
        else if (isBlock(s))
            block(L, s, key);
        else if (s.type !== "autonumber")
            branch(L, s, i, key);
    });
    L.problems.push(...L.nums.problems);
    return place(L);
};
/**
 * Lays out a sequence in one mode. Total: references to nothing are skipped and reported. Narrow lays out twice when
 * it must: words that would start left of where their message starts are wrapped to the room from there.
 */
export const layout = (model, context, mode) => {
    const plan = pass(model, context, mode, new Map());
    if (plan.mode !== "narrow" || context.width === undefined)
        return plan;
    const wraps = new Map();
    const em = plan.fonts.request.size;
    for (const p of plan.messages) {
        const room = plan.width - plan.margin - (Math.min(p.a.x, p.b.x) + START);
        if (p.label !== undefined && p.label.box.width > room + 0.5 && room >= 4 * em)
            wraps.set(p.key, room);
    }
    return wraps.size === 0 ? plan : pass(model, context, mode, wraps);
};
