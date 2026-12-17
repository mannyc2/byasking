/**
 * Shared plain scene-building, typography, path/marker, tinting, and framing primitives across all family kits
 * (`graph`, `order`, `chart`) and standalone diagram types, and the words every type's `describe` says (`says`).
 * Schema-free, Track-free, and side-effect-free.
 */
import * as Problem from "@effect-diagram/doc/Problem";
import * as Color from "@effect-diagram/scene/Color";
import * as Geometry from "@effect-diagram/scene/Geometry";
import * as Look from "@effect-diagram/scene/Look";
import * as Scene from "@effect-diagram/scene/Scene";
import * as Array from "effect/Array";
import * as Number from "effect/Number";
import * as Option from "effect/Option";
import * as String from "effect/String";
const tag = (part) => (part === undefined ? {} : { part });
/** Clamps `v` into `[lo, max(lo, hi)]`. */
// pattern-exception: PAT-04 — the kits' clamp, per element in the drawers that call it (bench: corpus draw 1.110 with effect/Number on this and the other per-call paths, 0.977 native, A/A 1.004)
// oxlint-disable-next-line effecttsgo/prefer-effect-number
export const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), Math.max(lo, hi));
/** Responsive margin: compact (`<480` -> narrow, else `wide / 2`) or full (`<600` -> narrow, else `wide`). */
export const marginOf = (m, room, full = false) => full
    ? room !== undefined && room < 600 ? m.space.margin.narrow : m.space.margin.wide
    : room !== undefined && room < 480
        ? m.space.margin.narrow
        : m.space.margin.wide / 2;
/** The font at a step of the look's type scale, as a style sets it: its step, weight and face; every kit's. */
export const fontOf = (m, step, s = {}) => {
    const t = m.type[s.size ?? step];
    const font = { ...(s.font === "mono" ? m.mono : m.font), size: t.size, lineHeight: t.line / t.size };
    return { ...font, weight: s.weight ?? t.weight, ...(s.italic === true ? { style: "italic" } : {}) };
};
/** Resolves a look rule's `strokeWidth` token or literal number against `m.stroke`, falling back to `fallback`. */
export const strokeWidth = (m, w, fallback) => Option.getOrElse(Look.widthOf(m, w), () => fallback);
/** Measures `text` wrapped at `maxWidth` without breaking any individual whitespace-delimited word. */
export const wrapWhole = (measure, text, font, maxWidth) => {
    const max = maxWidth !== undefined && globalThis.Number.isFinite(maxWidth) ? maxWidth : undefined;
    const t = measure({ text, font, maxWidth: max });
    if (max === undefined || t.lines.length < 2)
        return t;
    const widest = Number.ReducerMax.combineAll(Array.map(String.split(text, /\s+/), (w) => measure({ text: w, font }).width));
    return widest <= max ? t : measure({ text, font, maxWidth: widest });
};
const lineTo = Geometry.lineTo;
/** Straight runs through flat points, as flat cubics. */
export const poly = (pts) => {
    const out = pts.slice(0, 2);
    for (let i = 2; i + 1 < pts.length; i += 2)
        lineTo(out, pts[i] ?? 0, pts[i + 1] ?? 0);
    return out;
};
/** Appends straight runs to flat cubic points. */
export const lines = (out, ...pts) => {
    for (let i = 0; i + 1 < pts.length; i += 2)
        lineTo(out, pts[i] ?? 0, pts[i + 1] ?? 0);
    return out;
};
const K = Geometry.KAPPA;
/** Appends a quarter ellipse from the end of `out` to `(x, y)`, leaving along x first or along y first. */
export const quarter = (out, x, y, alongX) => {
    const x0 = out[out.length - 2] ?? x;
    const y0 = out[out.length - 1] ?? y;
    if (alongX)
        out.push(x0 + (x - x0) * K, y0, x, y - (y - y0) * K, x, y);
    else
        out.push(x0, y0 + (y - y0) * K, x - (x - x0) * K, y, x, y);
    return out;
};
/** Polyline as straight cubic segments; closes back to the start point when `closed` is true. */
export const outline = (pts, closed = false) => {
    const out = poly(pts);
    if (closed && pts.length >= 2)
        lineTo(out, pts[0] ?? 0, pts[1] ?? 0);
    return Scene.cubicOutline([{ points: out, closed }]);
};
/** A text mark from a measured box and font, its first line's top at `top`. */
export const text = (id, part, role, b, font, [x, top], fill = "text", anchor = "start") => ({
    _tag: "Text",
    id,
    role,
    ...tag(part),
    x,
    y: top + b.ascent,
    lines: b.lines,
    widths: b.widths,
    font,
    anchor,
    paint: { fill }
});
/** A rectangle; `radius` 0 is square. */
export const rect = (id, role, part, [x, y, width, height], paint, radius = 0) => ({
    _tag: "Rect",
    id,
    role,
    ...tag(part),
    x,
    y,
    width,
    height,
    ...(paint === undefined ? {} : { paint }),
    ...(radius > 0 ? { radius } : {})
});
/** A path through flat cubic outline points. */
export const path = (id, role, part, points, paint, closed = false) => ({
    _tag: "Path",
    id,
    role,
    ...tag(part),
    outline: Scene.cubicOutline([{ points, closed }]),
    paint
});
/** A circle (equal-radius ellipse). */
export const circle = (id, role, part, cx, cy, r, paint) => ({ _tag: "Ellipse", id, role, ...tag(part), cx, cy, rx: r, ry: r, paint });
/** A picture in a box: where it comes from, how it fills the box, where it is cropped to, its corners, and its words. */
export const image = (id, role, part, [x, y, width, height], picture) => ({ _tag: "Image", id, role, ...tag(part), x, y, width, height, ...picture });
/**
 * The marks as one group's (`Scene.Group`): each takes the group's id, and they stay one run in the order given, which
 * a writer draws as one element and which moves, turns, scales and fades as one. The scene takes the group itself in
 * its `groups`; `Scene.group` does both for a scene.
 */
export const group = (id, marks) => Array.map(marks, (m) => ({ ...m, group: id }));
/** A filled triangular arrowhead pointing along unit vector `(ux, uy)` with tip at `(x, y)`. */
export const arrowHead = (id, part, role, x, y, ux, uy, size, fill, half = size / 2) => {
    const bx = x - ux * size;
    const by = y - uy * size;
    const nx = -uy * half;
    const ny = ux * half;
    return path(id, role, part, outline([x, y, bx + nx, by + ny, bx - nx, by - ny], true).contours[0]?.points ?? [], {
        fill
    }, true);
};
/** Text halo bounds around a measured box positioned at `(x, top)` with `anchor`. */
export const textBox = (b, x, top, anchor, px = 3, py = 1) => {
    const left = anchor === "middle" ? x - b.width / 2 : anchor === "end" ? x - b.width : x;
    return [left - px, top - py, b.width + 2 * px, b.height + 2 * py];
};
/** Canvas-coloured backing rect and text mark (`[back, label]`). */
export const halo = (id, part, box, font, at, opt) => {
    const anchor = opt?.anchor ?? "start";
    const hb = textBox(box, at[0], at[1], anchor, opt?.px ?? 3, opt?.py ?? 1);
    return [
        rect(opt?.backId ?? `${id}#back`, "label", part, hb, { fill: "canvas" }, opt?.radius ?? 3),
        text(id, part, opt?.role ?? "label", box, font, at, opt?.fill ?? "text", anchor)
    ];
};
/** Measured optional title mark at `(margin, margin)` and the `y` below it. */
export const heading = (measure, m, title, margin, maxWidth, gap = 12) => {
    if (title === undefined || title === "")
        return undefined;
    const font = fontOf(m, "title");
    const box = measure(maxWidth === undefined ? { text: title, font } : { text: title, font, maxWidth });
    return {
        box,
        font,
        mark: text("title", undefined, "title", box, font, [margin, margin]),
        top: margin + box.height + gap
    };
};
/** Frames translated marks inside `margin` with an optional wrapped title above. */
export const frameScene = (type, m, measure, room, margin, bounds, marks, meta) => {
    const max = meta.titleMaxWidth ?? (room === undefined ? undefined : room - 2 * margin);
    const head = heading(measure, m, meta.title, margin, max, meta.titleGap ?? 12);
    const top = head?.top ?? margin;
    const empty = Scene.empty(Math.max(bounds.width, head?.box.width ?? 0) + 2 * margin, top + bounds.height + margin);
    const pts = meta.points === undefined ? {} : { points: meta.points };
    const base = Scene.translate({ ...empty, marks, ...pts }, { x: margin - bounds.x, y: top - bounds.y });
    return {
        ...base,
        type,
        title: meta.title ?? "",
        description: meta.description,
        marks: head === undefined ? base.marks : [head.mark, ...base.marks],
        ...(meta.palette === undefined ? {} : { palette: meta.palette }),
        layout: meta.layout ?? [],
        fit: { ...base.fit, problems: meta.fitProblems ?? [] }
    };
};
/** Author CSS colours turned into look tints (4.5:1 text / 3:1 line contrast), cached by short hash in `palette`. */
export const tinter = (look) => {
    const palette = {};
    const problems = [];
    const of = (css, none, at) => {
        if (css === undefined || !String.hasNonWhitespace(css))
            return none;
        const t = Look.tint(look, css);
        if (t.problems.length > 0) {
            problems.push(...Array.map(t.problems, (p) => ({ ...p, at, message: `${css} is no CSS colour; ${none} stands in` })));
            return none;
        }
        if (Option.exists(Color.rgba(css), (c) => c[3] === 0))
            return "none";
        let h = 0;
        for (const c of css)
            h = (h * 31 + Option.getOrElse(String.codePointAt(c, 0), () => 0)) >>> 0;
        const name = `tint-${h.toString(36)}`;
        palette[name] = t.swatch;
        return name;
    };
    return { palette, problems, of };
};
/**
 * SVG path data in a unit box (`M`, `L`, `H`, `V`, `C`, `Z`, absolute or relative) as subpaths of flat cubics; a
 * leading `!` strokes only. Read once and kept, a bounded number of paths (`Geometry.parsePath`).
 */
export const unitPath = Geometry.parsePath;
/** An empty board, for one draw. */
export const board = () => ({ under: [], marks: [], over: [], blocked: [], groups: [], problems: [] });
/** A board's marks in the order they are drawn: `under`, `marks`, then `over`. */
export const layered = (b) => [...b.under, ...b.marks, ...b.over];
/** Says a problem painting found at a part, by its key (`/<key>`), on the board. */
export const sayOn = (b, code, at, message) => {
    b.problems.push(Problem.make(code, `/${at}`, message));
};
// The words a type's `describe` says with, as the catalog's own do: every built-in type says its alt text with `says`.
/**
 * A count and the word for what it counts, the one for 1 and the other for any other number, both given as ICU plural
 * messages give them, so no plural is made from its singular: `counted(1, "section", "sections")` is "1 section",
 * `counted(0, "category", "categories")` "0 categories".
 */
export const counted = (n, one, many) => `${n} ${n === 1 ? one : many}`;
/** A list said as English says one: "a", "a and b", "a, b and c". */
export const listed = (words) => words.length < 2 ? Array.join(words, "") : `${Array.join(words.slice(0, -1), ", ")} and ${words.at(-1)}`;
/** Parts by the name a reader hears: each one's label, else its id. */
export const namesOf = (parts) => Array.map(parts, (p) => p.label ?? p.id);
/**
 * A drawing's description, as every built-in type says it: `<title>: a <kind> of <counts> in <within><detail>:
 * <items>.`, then its `lines`. Untitled, it starts "A <kind>". `says({ title: "Plan", kind: "flowchart", counts:
 * [[3, "step", "steps"], [2, "line", "lines"]], items: ["A", "B", "C"] })` is "Plan: a flowchart of 3 steps and 2
 * lines: A; B; C."
 */
export const says = (s) => {
    const an = /^[aeio]/i.test(s.kind);
    const head = s.title === undefined || s.title === ""
        ? `${an ? "An" : "A"} ${s.kind}`
        : `${s.title}: ${an ? "an" : "a"} ${s.kind}`;
    const counts = s.counts === undefined || s.counts.length === 0
        ? ""
        : ` of ${listed(Array.map(s.counts, ([n, one, many]) => counted(n, one, many)))}`;
    const within = s.within === undefined ? "" : ` in ${counted(...s.within)}`;
    const items = s.items ?? [];
    const most = s.most ?? 4;
    const more = items.length > most ? ` and ${items.length - most} more` : "";
    const named = items.length === 0 ? "" : `: ${Array.join(items.slice(0, most), "; ")}${more}`;
    return Array.join([`${head}${counts}${within}${s.detail ?? ""}${named}.`, ...(s.lines ?? [])], "\n");
};
