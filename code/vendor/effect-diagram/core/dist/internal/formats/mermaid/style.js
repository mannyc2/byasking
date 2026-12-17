import * as Array from "effect/Array";
import * as Option from "effect/Option";
import * as Predicate from "effect/Predicate";
import * as Record from "effect/Record";
import * as String from "effect/String";
import * as Struct from "effect/Struct";
import { rest } from "./meta.js";
import { arr, lossy, opt, tail } from "./text.js";
/**
 * A node's shape by its brackets, as flowchart and block write them: opening, closing and shape, the longest openings
 * first so a reader can try them in order.
 */
// dprint-ignore: longest opening brackets first (shared by `flowchart` and `block`)
export const BRACKETS = [
    ["(((", ")))", "dbl-circ"], ["((", "))", "circle"], ["([", "])", "stadium"], ["(", ")", "round"],
    ["[[", "]]", "subroutine"], ["[(", ")]", "cylinder"], ["[/", "/]", "parallelogram"], ["[/", "\\]", "trap-b"],
    ["[\\", "\\]", "lean-l"], ["[\\", "/]", "trap-t"], ["[", "]", "box"], ["{{", "}}", "hexagon"],
    ["{", "}", "diamond"], [">", "]", "odd"]
];
// dprint-ignore: a table
const CSS = {
    fill: "fill", stroke: "stroke", strokeWidth: "stroke-width", color: "color",
    dash: "stroke-dasharray", opacity: "opacity", weight: "font-weight"
};
/** Adds the class `name` to a part's space-separated `class`, once. */
export const classify = (part, name) => {
    const list = part.class === undefined ? [] : String.split(part.class, " ");
    if (!list.includes(name))
        part.class = Array.join([...list, name], " ");
};
/** Mermaid's CSS as a look style: entries missing `:` or unsupported properties are reported `lossy`. */
export const styleOf = (css, cx) => {
    const out = {};
    const left = [];
    for (const raw of String.split(css, /(?<!\\),(?![^(]*\))/)) {
        const part = String.trim(String.replace(raw, /\\,/g, ","));
        if (part === "")
            continue;
        const at = String.indexOf(part, ":");
        if (Option.isNone(at)) {
            left.push(part);
            continue;
        }
        const k = String.trim(String.slice(part, 0, at.value));
        const v = String.trim(String.slice(part, at.value + 1));
        const n = Number.parseFloat(v);
        if (k === "fill" || k === "stroke" || k === "color")
            out[k] = v;
        else if (k === "stroke-width" && Number.isFinite(n))
            out.strokeWidth = n;
        else if (k === "stroke-dasharray") {
            out.dash = Array.filter(Array.map(String.split(v, /[\s,]+/), Number), Number.isFinite);
        }
        else if (k === "opacity" && Number.isFinite(n))
            out.opacity = n;
        else if (k === "font-weight")
            out.weight = v === "bold" || n >= 550 ? 700 : 400;
        else
            left.push(part);
    }
    if (left.length > 0 && cx)
        lossy(cx, `the style ${Array.join(Array.map(left, (p) => `"${p}"`), ", ")} is not kept`);
    return out;
};
/** A look style as Mermaid's CSS, or `undefined` when Mermaid's lines cannot hold it. */
export const cssOf = (set) => {
    if (typeof set.strokeWidth === "string")
        return undefined;
    const out = [];
    for (const k of Struct.keys(set)) {
        const v = set[k];
        if (v === undefined)
            continue;
        const name = CSS[k];
        if (!name)
            return undefined;
        const value = typeof v === "object"
            ? Array.join(Array.map(v, (x) => `${x}`), " ")
            : `${v}${k === "strokeWidth" ? "px" : ""}`;
        out.push(`${name}:${value}`);
    }
    return out.length === 0 ? undefined : Array.join(out, ",");
};
/**
 * A look rule as one Mermaid line, or undefined: a class's as `classDef <class> <css>`, the collection `coll`'s as
 * `classDef default <css>`, one part's of `coll` that `has` as `style <id> <css>`.
 */
export const ruleLine = (r, coll, has) => {
    const css = cssOf(r.set);
    const w = r.when;
    if (css === undefined || Struct.keys(w).length !== 1)
        return undefined;
    if (w.class && /^[\p{L}\p{N}_-]+$/u.test(w.class) && w.class !== "default")
        return `classDef ${w.class} ${css}`;
    if (w.collection === coll)
        return `classDef default ${css}`;
    const [key = "", more] = w.ids ?? [];
    const id = String.slice(key, coll.length + 1);
    return more === undefined && String.startsWith(key, `${coll}/`) && has(id) ? `style ${id} ${css}` : undefined;
};
/**
 * `ruleLine` for a type with several collections: the collection is the rule's first id's (else `defColl`), and the
 * part is the one `keyOf` finds.
 */
export const multiRuleLine = (r, defColl, keyOf) => {
    const [key = ""] = r.when.ids ?? [];
    const coll = Option.match(String.indexOf(key, "/"), {
        onNone: () => defColl,
        onSome: (at) => String.slice(key, 0, at) || defColl
    });
    return ruleLine(r, coll, (id) => keyOf(id) === key);
};
/** The part key (`collection/id`) of `id` in the first of `colls` that holds it, or undefined. */
export const findKey = (colls, id) => {
    for (const [name, list] of colls) {
        if (list !== undefined && Array.some(list, (x) => x.id === id))
            return `${name}/${id}`;
    }
    return undefined;
};
/**
 * A look override split for writing: its trailing rules that Mermaid's lines can hold, as those lines (`line`), and the
 * rest, which front matter carries.
 */
export const carry = (look, line) => {
    const rules = look?.rules ?? [];
    const cut = tail(rules, (r) => line(r) !== undefined);
    const { rules: _, ...restLook } = look ?? {};
    const front = cut === 0 ? restLook : { ...restLook, rules: rules.slice(0, cut) };
    return {
        lines: Array.filter(Array.map(rules.slice(cut), (r) => line(r)), Predicate.isNotUndefined),
        look: Struct.keys(front).length === 0 ? undefined : front
    };
};
/** A `class a,b name1,name2` line: `apply` gets each id with each class name. */
export const classLine = (apply) => rest("class", (s, t, cx) => {
    const [ids, names = ""] = String.split(String.trim(t), /\s+/);
    for (const id of String.split(ids, ",")) {
        for (const name of String.split(names, ","))
            apply(s, String.trim(id), name, cx);
    }
});
const cssEach = (word, each) => rest(word, (s, t, cx) => {
    const [ids, ...css] = String.split(String.trim(t), /\s+/);
    const set = styleOf(Array.join(css, " "), cx);
    for (const id of String.split(ids, ","))
        each(s, id, set);
});
/**
 * A `classDef <name> <css>` line as a look rule (`styleOf`): `default` styles the collection `coll`, any other name a
 * class.
 */
export const classDefLine = (coll, rules) => cssEach("classDef", (s, name, set) => rules(s).push({ when: name === "default" ? { collection: coll } : { class: name }, set }));
/** A `style <id> <css>` line as a look rule for the part `coll/<idOf(id)>`. */
export const styleLine = (coll, rules, idOf = globalThis.String) => cssEach("style", (s, id, set) => rules(s).push({ when: { ids: [`${coll}/${idOf(String.trim(id))}`] }, set }));
/** A `style <id> <css>` line kept as `[id, style]` until the parts are known (`applyStyles`). */
export const deferStyle = (styled) => cssEach("style", (s, id, set) => styled(s).push([id, set]));
/** Deferred `style` lines as look rules for the parts `keyOf` finds; a style that names no part is reported `lossy`. */
export const applyStyles = (cx, styled, rules, keyOf) => {
    for (const [id, set] of styled) {
        const key = keyOf(id);
        if (key)
            rules.push({ when: { ids: [key] }, set });
        else
            lossy(cx, `the style of ${id} names no part`);
    }
};
/**
 * A group block's open line: the group `id` in `groups` (made by `make` with its parent, the enclosing group's id,
 * when it is new; its span kept under `spanKey`), and the block's scope set to it with nothing seen yet.
 */
export const openGroup = (cx, groups, id, make, spans, spanKey) => {
    const parent = cx.enclosing("id", 1);
    const group = ensure(groups, id, () => make(parent), spans, cx.span, spanKey);
    cx.scope.id = id;
    cx.scope.seen = new Set();
    return group;
};
/**
 * A block's close, for grammars whose blocks own the parts first named inside them: each id the block saw (its `seen`)
 * without an owner gets the block's id.
 */
export const closeOwner = (ownerOf) => (s, cx) => {
    const { id, seen } = cx.scope;
    const owner = ownerOf(s);
    if (id !== undefined && seen !== undefined) {
        for (const n of seen)
            if (!owner.has(n))
                owner.set(n, id);
    }
};
/**
 * The trailing layout rules that only set a group's direction (a `Group` rule with `direction` for one of `groups`):
 * the ones a grammar writes as `direction` lines inside its groups.
 */
export const groupDirs = (rules = [], groups = []) => {
    const ids = new Set(Array.map(groups, (g) => g.id));
    return rules.slice(tail(rules, (r) => r._tag === "Group" && ids.has(r.group) && r.direction !== undefined && Struct.keys(r).length === 3));
};
/** Writes `class <id> <names>` for each part with classes; `onMissing` for one without an id. */
export const emitClasses = (parts, say, onMissing) => {
    for (const p of parts) {
        if (p.class === undefined)
            continue;
        if (p.id === undefined)
            onMissing?.();
        else
            say(`class ${p.id} ${Array.join(String.split(p.class, " "), ",")}`);
    }
};
/**
 * A graph type's front matter: the title, a description that spans lines, the layout settings less their direction and
 * the rules `drop` takes, and the look override less the rules written as lines (`carry` with `rule`).
 */
export const graphFront = (m, coll, has, drop = (_) => false, rule = (r) => ruleLine(r, coll, has)) => {
    const { direction: _, rules = [], ...layout } = m.layout ?? {};
    const kept = Array.filter(rules, (r) => !drop(r));
    const restLayout = kept.length === 0 ? layout : { ...layout, rules: kept };
    return {
        ...(m.title === undefined ? {} : { title: m.title }),
        ...(m.description !== undefined && String.includes(m.description, "\n") ? { description: m.description } : {}),
        layout: Struct.keys(restLayout).length === 0 ? undefined : restLayout,
        look: carry(m.look, rule).look
    };
};
/** Gets or creates `key` in `map`, recording `span` under `spanKey` on first insertion. */
export const ensure = (map, key, make, spans, span, spanKey = key) => {
    let v = map.get(key);
    if (v === undefined) {
        map.set(key, v = make());
        spans.set(spanKey, span);
    }
    return v;
};
/** An empty map of spans by key, for `ensure`. */
export const spans = () => new Map();
/** A grammar state's title and description, both unset. */
export const titled = () => ({ title: opt(), description: opt() });
/** A graph grammar's state to start from: title, description, direction (`way`), spans and look rules. */
export const graphHead = () => ({ ...titled(), way: opt(), spans: spans(), rules: arr() });
/** Flushes recorded per-item spans into `cx.track` once a deferred-build collection is finalized (#1). */
export const flushSpans = (cx, collection, items, spanOf) => {
    Array.forEach(items, (item, i) => {
        const at = spanOf(item, i);
        if (at)
            cx.track(collection, i, at);
    });
};
