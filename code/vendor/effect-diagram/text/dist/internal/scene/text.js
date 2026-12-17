/**
 * Plain text measuring: advance widths from font tables, balanced wrapping, ellipsis. No Effect runtime, so a drawing
 * can measure in its inner loop and a page that only draws loads nothing else.
 */
import * as Array from "effect/Array";
import * as Number from "effect/Number";
import * as Option from "effect/Option";
import * as String from "effect/String";
import * as G from "./geist.js";
const codes = /*#__PURE__*/ Array.map(
/*#__PURE__*/ Array.fromIterable(G.chars), (c) => Option.getOrElse(String.codePointAt(c, 0), () => 0));
const weights = [G.w400, G.w500, G.w600];
const tables = /*#__PURE__*/ Array.map(weights, (w) => new Map(Array.map(codes, (cp, i) => [cp, w[i] ?? 0])));
const slot = (weight) => (weight <= 450 ? 0 : weight <= 550 ? 1 : 2);
// pattern-exception: PAT-04 — the measuring loop, per character of every label (bench: textWraps 3.1× on effect/String; Number.clamp and between 9 to 50× in per-element loops, PAT-04)
/* oxlint-disable effecttsgo/prefer-effect-string, effecttsgo/prefer-effect-number */
const inRanges = (cp, rs) => {
    for (let i = 0; i < rs.length; i += 2)
        if (cp >= (rs[i] ?? 0) && cp <= (rs[i + 1] ?? -1))
            return true;
    return false;
};
// dprint-ignore: zero-width controls/marks/ZWJ and East Asian Wide/Fullwidth/emoji fallback pairs
const ZERO = [0, 8, 10, 31, 127, 127, 0x0300, 0x036f, 0x064b, 0x065f, 0x0670, 0x0670, 0x200b, 0x200d, 0xfe00, 0xfe0f, 0xfeff, 0xfeff];
// dprint-ignore
const WIDE = [0x1100, 0x115f, 0x2329, 0x232a, 0x2e80, 0x303e, 0x3040, 0xa4cf, 0xa960, 0xa97c, 0xac00, 0xd7a3, 0xf900, 0xfaff, 0xfe10, 0xfe19, 0xfe30, 0xfe6f, 0xff01, 0xff60, 0xffe0, 0xffe6, 0x1f300, 0x1faff, 0x20000, 0x3fffd];
const advanceAt = (table, cp) => {
    if (cp === 9)
        return (table?.get(32) ?? table?.get(110) ?? 0) * 4;
    if (inRanges(cp, ZERO))
        return 0;
    const hit = table?.get(cp);
    if (hit !== undefined)
        return hit;
    if (inRanges(cp, WIDE))
        return G.unitsPerEm;
    const n = table?.get(110) ?? 0;
    return Number.between(cp, { minimum: 1536, maximum: 1791 }) ? n * 0.68 : n;
};
/** ASCII advances per weight, read by index: labels are mostly ASCII, and a Map lookup per character dominates. */
const ascii = /*#__PURE__*/ Array.map(tables, (t) => Float64Array.from({ length: 128 }, (_, cp) => advanceAt(t, cp)));
/** The bundled default face (the Geist subset), at 400, 500 and 600. Unknown: 1 em for wide/emoji, Arabic ~0.4 em, marks 0, else "n". */
export const builtin = {
    unitsPerEm: G.unitsPerEm,
    ascent: G.ascent,
    descent: G.descent,
    advance: (cp, weight = 400) => advanceAt(tables[slot(weight)], cp),
    kern: () => 0
};
/** A string's width in px at a size and weight, from a table. */
const widthOf = (table, text, size, weight) => {
    let units = 0;
    const fast = table === builtin ? ascii[slot(weight)] : undefined;
    if (fast !== undefined) {
        for (let i = 0; i < text.length; i++) {
            const c = text.charCodeAt(i);
            const cp = c < 128 ? c : text.codePointAt(i) ?? c;
            units += cp < 128 ? fast[cp] ?? 0 : advanceAt(tables[slot(weight)], cp);
            if (cp > 0xffff)
                i++;
        }
        return (units * size) / table.unitsPerEm;
    }
    let left = -1;
    for (const ch of text) {
        const cp = ch.codePointAt(0) ?? 0;
        if (cp === 9)
            units += table.advance(32, weight) * 4;
        else if (cp !== 10 && cp !== 13)
            units += table.advance(cp, weight) + (left < 0 ? 0 : table.kern(left, cp));
        left = cp === 9 || cp === 10 || cp === 13 ? -1 : cp;
    }
    return (units * size) / table.unitsPerEm;
};
/** Where a word may break: after a dash, a slash, an underscore, `:`, `,`, `;` or `|`; never at a full stop (`Britain.Some`). */
const BREAK_AFTER = /(?<=[-/–—_:,;|])(?=\S)/;
/**
 * Where a word too wide for its line breaks first: before a full stop or an opening bracket (`network` `.ts`,
 * `RejectPromise` `(reason)`), or before a capital after a small letter (`Ordered` `Collection`).
 */
const INSIDE = /(?=[.(]\S)|(?<=\p{Ll})(?=\p{Lu})/gu;
const SLACK = 0.01;
// pattern-exception: PAT-04 — the wrapping loop, per word of every label (bench: textWraps 1.31× on effect/Array)
/* oxlint-disable effecttsgo/prefer-effect-string, effecttsgo/prefer-effect-array */
/** The largest integer in `[lo, hi]` that `ok` holds for, by halving, as `ok` holds up to some point and not after. */
const lastFit = (lo, hi, ok) => {
    let best;
    while (lo <= hi) {
        const mid = (lo + hi) >>> 1;
        if (ok(mid)) {
            best = mid;
            lo = mid + 1;
        }
        else
            hi = mid - 1;
    }
    return Option.fromUndefinedOr(best);
};
/**
 * A word's lines at `max`: cut at the last natural boundary that fits, else with a hyphen after as many code points
 * as fit (by halving, never splitting a surrogate pair), never leaving a line one or two code points.
 */
const cut = (s, max, width) => {
    if (width(s) <= max + SLACK)
        return [s];
    const cps = Array.fromIterable(s);
    if (cps.length < 6)
        return [s];
    const head = (n, end = "") => cps.slice(0, n).join("") + end;
    const fits = (n, end = "") => n >= 3 && cps.length - n >= 3 && width(head(n, end)) <= max + SLACK;
    // The last natural break that fits, walking code points along the matches' UTF-16 offsets.
    let natural;
    let k = 0;
    let u = 0;
    for (const m of s.matchAll(INSIDE)) {
        while (k < cps.length && u < m.index)
            u += (cps[k++] ?? "").length;
        if (u === m.index && fits(k))
            natural = k;
    }
    const at = natural ?? Option.getOrUndefined(lastFit(3, cps.length - 3, (n) => fits(n, "-")));
    return at === undefined ? [s] : [head(at, at === natural ? "" : "-"), ...cut(cps.slice(at).join(""), max, width)];
};
/** Lines filled in turn at `max`; a segment wider than `max` is cut where `cut` says, else keeps a line to itself. */
const greedy = (segs, max, spaceW, width) => {
    const lines = [];
    let line = "";
    let lw = 0;
    for (const seg of segs) {
        const gap = line === "" || !seg.space ? 0 : spaceW;
        if (lw + gap + seg.w <= max + SLACK) {
            line += (gap > 0 ? " " : "") + seg.text;
            lw += gap + seg.w;
            continue;
        }
        if (line !== "")
            lines.push(line);
        const parts = cut(seg.text, max, width);
        line = parts.pop() ?? "";
        lines.push(...parts);
        lw = width(line);
    }
    if (line !== "")
        lines.push(line);
    return lines;
};
/** As few lines as greedy gives at `max`, then the narrowest width, in eight halvings, that keeps that count. */
const balanced = (segs, max, spaceW, width) => {
    let best = greedy(segs, max, spaceW, width);
    let lo = Math.min(max, Number.ReducerMax.combineAll(segs.map((s) => s.w)));
    let hi = max;
    for (let i = 0; i < 8 && best.length > 1 && hi - lo > 1; i++) {
        const mid = (lo + hi) / 2;
        const lines = greedy(segs, mid, spaceW, width);
        if (lines.length <= best.length) {
            hi = mid;
            best = lines;
        }
        else
            lo = mid;
    }
    return best;
};
/** Balanced lines at `maxWidth`: as few as greedy gives, then the narrowest width that keeps that count. */
export const wrap = (run, width) => {
    const max = run.maxWidth ?? Infinity;
    const spaceW = width(" ");
    const out = [];
    for (const paragraph of run.text.split(/\r\n|\n|\r/)) {
        if (max === Infinity || width(paragraph) <= max + SLACK) {
            out.push(paragraph);
            continue;
        }
        const segs = paragraph.split(" ").filter((word) => word !== "").flatMap((word, i) => word.split(BREAK_AFTER).map((part, j) => ({ text: part, w: width(part), space: j === 0 && i > 0 })));
        out.push(...(Array.isReadonlyArrayNonEmpty(segs) ? balanced(segs, max, spaceW, width) : [""]));
    }
    return out;
};
/* oxlint-enable effecttsgo/prefer-effect-string, effecttsgo/prefer-effect-array */
const ellipsize = (raw, maxW, width) => {
    const clean = String.replace(raw, /-$/, "");
    if (width(`${clean}…`) <= maxW)
        return `${clean}…`;
    const cps = Array.fromIterable(clean);
    const head = (n) => String.trimEnd(Array.join(Array.take(cps, n), ""));
    return `${head(Option.getOrElse(lastFit(0, cps.length, (n) => width(`${head(n)}…`) <= maxW), () => 0))}…`;
};
/** The lines cut to `maxLines`, the last kept one ellipsized; none at all when `maxLines` is 0 or less. */
const cutTo = (run, lines, width) => {
    const most = run.maxLines;
    if (most === undefined)
        return { lines, truncated: false };
    if (most <= 0)
        return { lines: [], truncated: run.text.length > 0 };
    if (lines.length <= most)
        return { lines, truncated: false };
    const kept = Array.take(lines, most);
    const last = ellipsize(kept[kept.length - 1] ?? "", run.maxWidth ?? Infinity, width);
    return { lines: Array.append(Array.dropRight(kept, 1), last), truncated: true };
};
/** A `Measure` from a width function: wraps, cuts to `maxLines` with an ellipsis, and boxes the lines. */
const measureWith = (textWidth, table) => (run) => {
    const font = run.font;
    const width = (s) => textWidth(font, s);
    const { lines, truncated } = cutTo(run, wrap(run, width), width);
    const t = table(font);
    const lh = (font.lineHeight ?? 1.25) * font.size;
    const widths = Array.map(lines, width);
    const content = ((t.ascent - t.descent) * font.size) / t.unitsPerEm;
    return {
        width: Math.max(0, Number.ReducerMax.combineAll(widths)),
        height: lines.length * lh,
        ascent: (lh - content) / 2 + (t.ascent * font.size) / t.unitsPerEm,
        lines,
        widths,
        truncated
    };
};
/** A `Measure` over tables by family; unknown families measure with the default face's widths. */
export const fromTables = (tables) => {
    const table = (font) => tables.get(font.family) ?? builtin;
    return measureWith((font, s) => widthOf(table(font), s, font.size, font.weight ?? 400), table);
};
export const measure = /*#__PURE__*/ fromTables(/*#__PURE__*/ new Map());
// dprint-ignore
const GENERIC = /*#__PURE__*/ new Set(["sans-serif", "serif", "monospace", "system-ui", "ui-sans-serif", "ui-serif", "ui-monospace", "cursive", "fantasy"]);
const cssFamily = (family) => {
    const plain = String.toLowerCase(String.trim(family));
    return GENERIC.has(plain) ? plain : `"${String.replace(family, /["\\]/g, "\\$&")}"`;
};
/** A `Measure` by a browser canvas, for fonts the page loaded without a file; the default face's widths without one. */
export const canvas = () => {
    const context = typeof OffscreenCanvas === "function" ? new OffscreenCanvas(1, 1).getContext("2d") : null;
    if (context === null)
        return measure;
    return measureWith((font, s) => {
        context.font = `${font.style ?? "normal"} ${font.weight ?? 400} ${font.size}px ${cssFamily(font.family)}`;
        return context.measureText(s).width;
    }, () => builtin);
};
