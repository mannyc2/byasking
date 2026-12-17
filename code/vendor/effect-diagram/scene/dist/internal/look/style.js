/**
 * The look's rules, applied once for every type alike. The pipeline makes one `Styles` a draw, from the type's look,
 * its collections and the model: the drawing reads from it what it measures or places (`Look.Shaping`: text size,
 * weight and face, shape, icon, line ends) and `hidden`; after fitting, `paint` sets the rest on every mark by its
 * part and role (fill and stroke, their width and dash, opacity, text colour), the chrome (title, axis, grid, legend)
 * by rules that name its role, and leaves out what a rule hides. `unhonored` says each field a rule sets that the
 * type does not draw. No Schema and no Effect.
 */
import * as Part from "@effect-diagram/doc/Part";
import * as Problem from "@effect-diagram/doc/Problem";
import * as Array from "effect/Array";
import { pipe } from "effect/Function";
import * as Number from "effect/Number";
import * as Option from "effect/Option";
import * as String from "effect/String";
import * as Struct from "effect/Struct";
import * as Color from "../../Color.js";
import { lies } from "../scene/lint.js";
import { ordered, styler } from "./look.js";
import { colorOf, schemesOf } from "./palettes.js";
/** What a rule sets that changes what is measured or placed (`Look.Shaping`): only a drawing can honour it. */
const SHAPING = ["size", "weight", "font", "shape", "icon", "head", "tail"];
const NONE = {};
/** A rule that names no part: a chrome mark (no part) takes it when it names the mark's role. */
const partless = (w) => w.ids === undefined && w.class === undefined && w.where === undefined && w.collection === undefined;
/**
 * The styles of one type's model: each part's element found by its key (`collection/key`, as `Keys.keysOf` keys
 * it) in the collections the type keys, so `class` and `where` test the part's own fields; under the rules, the
 * type's own style for a part (`Drawable.styles`).
 */
export const make = (look, type, colls, model, own = []) => {
    const rules = ordered(look.rules);
    const mine = new Map(own);
    const memo = new Map();
    const parts = new Map();
    for (const c of rules.length === 0 ? [] : colls) {
        for (const [k, element] of Part.keyed(model, c))
            parts.set(`${c.key}/${k}`, element);
    }
    const split = (part) => Option.match(String.indexOf(part, "/"), {
        onNone: () => ["", part],
        onSome: (at) => [String.slice(part, 0, at), String.slice(part, at + 1)]
    });
    const of = styler(look, type);
    // Chrome (no part) takes a rule only when it names the mark's role and no part.
    const chrome = (role) => Array.reduce(rules, NONE, (out, { set, when: w }) => w.role === role && partless(w) && (w.type ?? type) === type ? { ...out, ...set } : out);
    const styles = (part, role) => {
        const k = `${role}\u0000${part ?? ""}`;
        let out = rules.length === 0 && mine.size === 0 ? NONE : memo.get(k);
        if (out === undefined) {
            out = part === undefined ? chrome(role) : { ...mine.get(part), ...of(...split(part), parts.get(part), role) };
            memo.set(k, out = Struct.keys(out).length === 0 ? NONE : out);
        }
        return out;
    };
    const picks = (r) => Array.some(Array.fromIterable(parts.keys()), (part) => Part.picks(r.when, type, ...split(part), parts.get(part)));
    return Object.assign(styles, { rules, picks, parted: colls.length > 0, owned: mine.size > 0 });
};
/** A look rule's stroke width, a token or px, against the look's strokes. */
export const widthOf = (m, w) => typeof w === "number" ? w : w === undefined ? undefined : m.stroke[w];
/** Whether a colour reads on the canvas, 3:1, in each of the look's schemes. */
const reads = (look, c) => Array.every(schemesOf(look), ([, p]) => Option.exists(Color.ratio(colorOf(p, c) ?? c, colorOf(p, "canvas") ?? ""), Number.isGreaterThanOrEqualTo(3)));
/** Marks a rule leaves unpainted when it is not text: halos, ornaments and grips. */
const KEPT = /*#__PURE__*/ new Set(["label", "decoration", "handle"]);
const shown = (c) => c !== undefined && c !== "none";
const put = (p, k, v) => {
    if (v !== undefined)
        p[k] = v;
};
const isLine = (m) => m._tag === "Path" && Array.every(m.outline.contours, (c) => !c.closed);
const isShape = (m) => m._tag !== "Text" && m._tag !== "Icon" && m._tag !== "Image";
/** A mark no paint shows: one at opacity 0, or a shape with neither fill nor stroke (room, a press target). */
const unseen = (m) => m.paint?.opacity === 0 || (isShape(m) && !isLine(m) && !shown(m.paint?.fill) && !shown(m.paint?.stroke));
/**
 * A shape or line painted from its style where it is drawn: its fill if it has one, its outline or line with the
 * stroke's width and dash, and the effects and blend of either. A line end (an edge's shape that is not the part's own
 * mark: a head, a rail's dot) takes its line's colour, as its fill too unless it is hollow (on the canvas). Whether a
 * rule's fill now paints the shape.
 */
const shape = (m, p, s, metrics) => {
    const line = isLine(m);
    const fills = !line && shown(p["fill"]);
    const strokes = p["stroke"] !== "canvas" && (line || shown(p["stroke"]));
    if (fills || strokes) {
        put(p, "effect", s.effect);
        put(p, "blend", s.blend);
    }
    if (strokes)
        put(p, "stroke", s.stroke);
    if (m.role === "edge" && !line && m.id !== m.part) {
        if (fills && p["fill"] !== "canvas")
            put(p, "fill", s.stroke);
        return false;
    }
    if (fills)
        put(p, "fill", s.fill);
    if (strokes) {
        put(p, "strokeWidth", widthOf(metrics, s.strokeWidth));
        put(p, "dash", s.dash);
    }
    return fills && s.fill !== undefined;
};
/**
 * Every mark painted from its style, but for the fields the type `draws` itself: text takes `color`, a shape or line
 * its `fill` and `stroke` as drawn, every mark `opacity`. A mark whose style hides it is left out, an unseen one kept
 * as it is, and words on a part whose shape a rule fills read on it (`ink`) unless a rule sets their colour.
 */
export const paint = (scene, styles, look, draws) => {
    if (styles.rules.length === 0 && !styles.owned)
        return scene;
    const skip = Array.filter(draws, (f) => !Array.some(SHAPING, (k) => k === f));
    const own = (m) => {
        const s = styles(m.part, m.role);
        if (skip.length === 0 || s === NONE)
            return s;
        const kept = Struct.omit(s, skip);
        return Struct.keys(kept).length === 0 ? NONE : kept;
    };
    const bodies = new Map();
    const painted = Array.flatMap(scene.marks, (m) => {
        const s = own(m);
        if (s.hidden === true)
            return [];
        if (s === NONE || unseen(m))
            return [m];
        const p = { ...m.paint };
        put(p, "opacity", s.opacity);
        const mark = { ...m, paint: p };
        const body = isShape(m) && !KEPT.has(m.role) && shape(m, p, s, look.metrics);
        if (body && m.part !== undefined) {
            const shapes = bodies.get(m.part);
            if (shapes === undefined)
                bodies.set(m.part, [mark]);
            else
                shapes.push(mark);
        }
        return [mark];
    });
    // A colour chosen for the rule's fill stays off words beside that fill where it would not read (a rail's label).
    const words = (m) => {
        const s = own(m);
        const on = bodies.get(m.part) ?? [];
        const off = s.color !== undefined && s.fill !== undefined && !reads(look, s.color) && !lies(m, on);
        const color = off ? undefined : s.color;
        const ink = color === undefined && on.length > 0 && (m.paint?.fill === undefined || m.paint.fill === "text");
        return color === undefined && !ink ? m : { ...m, paint: { ...m.paint, fill: color ?? "ink" } };
    };
    return { ...scene, marks: Array.map(painted, (m) => (m._tag === "Text" ? words(m) : m)) };
};
/**
 * Each field a rule sets that the type does not draw, as `unhonored` with a fix where the model's own look holds the
 * rule (`own`, by path): a shaping field the drawing does not read (`draws`), and for a type with no parts, any rule
 * for it. A rule that picks no part says nothing.
 */
export const unhonored = (styles, type, draws, own, scoped = [], marks = []) => {
    const out = [];
    const say = (at, message) => out.push(Problem.removable("unhonored", at, message));
    const pathOf = (r) => pipe(Array.findFirst(own, ([o]) => o === r), Option.map(([, at]) => at), Option.getOrElse(() => ""));
    for (const r of styles.rules) {
        const isChrome = partless(r.when) && r.when.role !== undefined && (r.when.type ?? type) === type &&
            Array.some(marks, (m) => m.part === undefined && m.role === r.when.role);
        if (!styles.parted && !isChrome) {
            const at = pathOf(r);
            if ((r.when.type ?? (at === "" && !scoped.includes(r) ? undefined : type)) === type) {
                say(at, `a ${type} diagram has no parts, so a look rule for it sets nothing`);
            }
            continue;
        }
        const undrawn = Array.filter(SHAPING, (f) => r.set[f] !== undefined && !Array.contains(draws, f));
        if (undrawn.length === 0 || (!isChrome && !styles.picks(r)))
            continue;
        const at = pathOf(r);
        for (const f of undrawn)
            say(at === "" ? "" : `${at}/set/${f}`, `${type} does not draw a look rule's ${f}`);
    }
    return out;
};
