import * as Array from "effect/Array";
import * as Option from "effect/Option";
import * as Predicate from "effect/Predicate";
import * as Schema from "effect/Schema";
import * as SchemaGetter from "effect/SchemaGetter";
import * as String from "effect/String";
import { defined, lossy, oneLine, warn } from "./text.js";
/** Mermaid's direction words and arrows as layout directions: `TD` is `TB`, and `v`, `^`, `>` and `<` point the way. */
// dprint-ignore: a table
export const DIRECTIONS = {
    TB: "TB", TD: "TB", BT: "BT", LR: "LR", RL: "RL", v: "TB", "^": "BT", ">": "LR", "<": "RL"
};
const META = /^(?:title\s+(.*)|accTitle\s*:\s*(.*)|accDescr\s*(?::\s*(.*)|\{([^}]*)\}))$/s;
/**
 * Reads a `title …`, `accTitle: …`, `accDescr: …` or `accDescr { … }` line into `s`'s title or description; undefined
 * when `t` is none of them.
 */
export const readMeta = (s, t) => {
    const meta = META.exec(t);
    if (!meta)
        return undefined;
    const [, title, acc, said, block] = meta;
    return title !== undefined || acc !== undefined
        ? { ...s, title: String.trim(title ?? acc ?? "") }
        : { ...s, description: String.replace(String.trim(said ?? block ?? ""), /\n\s+/g, "\n") };
};
/** A line that starts with `word`: `read` gets the rest of it. */
export const rest = (word, read) => ({
    pattern: `${word} {rest:Rest}`,
    read: (s, v, cx) => read(s, globalThis.String(v["rest"] ?? ""), cx)
});
/** Any line: `read` gets all of it, as a grammar's catch-all. */
export const stmt = (read) => ({
    pattern: "{s:Rest}",
    read: (s, v, cx) => read(s, globalThis.String(v["s"] ?? ""), cx)
});
/** The header line: any of `words` alone (a type's keyword and its aliases), read as nothing. */
export const header = (...words) => ({
    pattern: "{kw}",
    slots: { kw: { _tag: "Word", of: words } },
    read: () => { }
});
/**
 * A header that may carry a direction (`flowchart LR`): `set` gets it, and a word that is no direction fails the line.
 * `onWord` sees which of `words` it was.
 */
export const directedHeader = (words, set, onWord) => ({
    pattern: "{kw}{rest:Rest}",
    slots: { kw: { _tag: "Word", of: words } },
    read: (s, v, cx) => {
        const kw = globalThis.String(v["kw"]);
        const d = String.trim(globalThis.String(v["rest"] ?? ""));
        onWord?.(s, kw, cx);
        if (d === "")
            return;
        const dir = DIRECTIONS[d];
        if (dir)
            set(s, dir, kw, cx);
        else
            cx.fail(`expected a direction (TB, TD, BT, LR or RL), found "${d}"`);
    }
});
/** A `direction TB` line (or TD, BT, LR, RL): `set` gets the layout direction. */
export const direction = (set) => ({
    pattern: "direction {d:Word}",
    slots: { d: { _tag: "Word", of: ["TB", "TD", "BT", "LR", "RL"] } },
    read: (s, v, cx) => set(s, DIRECTIONS[globalThis.String(v["d"])] ?? "TB", cx)
});
/** Lines that start with `word`, read and dropped: each is reported `lossy`, `msg` saying what of the rest is lost. */
export const skipLine = (word, msg) => rest(word, (_, t, cx) => lossy(cx, msg ? msg(t) : `${word} lines are not kept`));
/** A `title …` line into the title, through `map`. */
export const title = (map = (s) => s) => ({
    pattern: "title {t:Rest}",
    read: (s, v) => ({ ...s, title: map(globalThis.String(v["t"])) })
});
/** An `accTitle: …` line into the title; with `ifMissing`, only when no title is set, else reported `lossy`. */
export const accTitle = (ifMissing = false) => ({
    pattern: "accTitle:{t:Rest}",
    read: (s, v, cx) => ifMissing && s.title !== undefined
        ? lossy(cx, "accTitle is kept only when there is no title")
        : { ...s, title: String.trim(globalThis.String(v["t"])) }
});
/**
 * An `accDescr: …` line or `accDescr { … }` block into the description, through `map`. `stripBlank` trims a block's
 * lines and drops the blank ones.
 */
export const accDescr = (stripBlank = false, map = (s) => s) => ({
    pattern: "accDescr{t:Rest}",
    read: (s, v) => {
        const t = String.trim(globalThis.String(v["t"]));
        if (!stripBlank)
            return { ...s, description: map(String.trim(String.replace(t, /^:|^\{([\s\S]*)\}$/, "$1"))) };
        const block = /^\{([\s\S]*)\}$/.exec(t)?.[1];
        const lines = (b) => Array.filter(Array.map(String.split(b, "\n"), (l) => String.trim(l)), (l) => l !== "");
        return {
            ...s,
            description: map(block === undefined ? String.replace(t, /^:\s*/, "") : Array.join(lines(block), "\n"))
        };
    }
});
/**
 * `title` and `accTitle` lines into the title (an `accTitle` only while no title is set, else reported `lossy`), and
 * `accDescr` (`accDescr(true, mapDescr)`).
 */
export const titles = (mapTitle = (s) => s, mapDescr = (s) => s) => [{
        pattern: "{kw}{text:Rest}",
        slots: { kw: { _tag: "Word", of: ["title", "accTitle"] } },
        read: (s, v, cx) => v["kw"] === "title" || s.title === undefined
            ? { ...s, title: mapTitle(String.replace(String.trim(globalThis.String(v["text"] ?? "")), /^:\s*/, "")) }
            : lossy(cx, "accTitle is kept only when there is no title")
    }, accDescr(true, mapDescr)];
/** Front matter to write: the title and description when set, then `extra`. */
export const plainFront = (m, extra) => ({
    ...(m.title === undefined ? {} : { title: m.title }),
    ...(m.description === undefined ? {} : { description: m.description }),
    ...extra
});
/**
 * A chart's front matter: its title and description only when they span lines (`writeChartMeta` writes one-line ones as
 * lines), and `config` under `config.<section>`, its unset keys dropped.
 */
export const chartFront = (m, section, config) => {
    const kept = config && defined({ ...config });
    return {
        ...(m.title !== undefined && !oneLine(m.title) ? { title: m.title } : {}),
        ...(m.description !== undefined && !oneLine(m.description) ? { description: m.description } : {}),
        ...(section && kept ? { config: { [section]: kept } } : {})
    };
};
/**
 * Writes a one-line title (`title …`, through `fmt`) and description (`accDescr: …`) as lines: the ones `chartFront`
 * leaves out.
 */
export const writeChartMeta = (m, w, fmt = (s) => s) => {
    if (oneLine(m.title))
        w.line(`title ${fmt(m.title)}`);
    if (oneLine(m.description))
        w.line(`accDescr: ${m.description}`);
};
/** Writes a one-line description as `accDescr: …`. */
export const writeDescr = (m, w) => {
    if (m.description !== undefined && !String.includes(m.description, "\n"))
        w.line(`accDescr: ${m.description}`);
};
/** A value as a problem shows it: a string quoted (cut at 40 characters), a list or a mapping named, else as written. */
const shown = (v) => Predicate.isString(v)
    ? `"${v.length > 40 ? `${String.slice(v, 0, 39)}…` : v}"`
    : Array.isArray(v)
        ? "a list"
        : Predicate.isObject(v)
            ? "a mapping"
            : globalThis.String(v);
/**
 * Says that the value at `path` is not what its field `takes` (a warning, `unsupported` as `warn` reports what the
 * reader drops), and gives the model as it is, so the model keeps its default and the value is not also `lossy`.
 */
const mistyped = (m, report, path, takes, v) => {
    warn({ report }, `${path} takes ${takes}, not ${shown(v)}: the default is kept`);
    return m;
};
/** A field's read: what `decode` gives, set at `key`, else `mistyped`. */
const decoded = (key, decode, takes) => (m, v, report, path) => Option.match(decode(v), { onNone: () => mistyped(m, report, path, takes, v), onSome: (x) => ({ ...m, [key]: x }) });
/**
 * A numeric front-matter field for `key`: read when finite and at least `min`, capped at `max`, times `scale`, rounded
 * as `round` says; written divided by `scale`. Any other value is a warning that says what the field takes, and the
 * model keeps its default.
 */
export const num = (key, o) => {
    const unscaled = (s) => (o?.scale === undefined ? s : s / o.scale);
    const scaled = (v) => {
        const s = (o?.max === undefined ? v : Math.min(v, o.max)) * (o?.scale ?? 1);
        return o?.round === "floor" ? Math.floor(s) : o?.round === "round" ? Math.round(s) : s;
    };
    const from = o?.min === undefined ? Schema.Finite : Schema.Finite.check(Schema.isGreaterThanOrEqualTo(o.min));
    const codec = from.pipe(Schema.decodeTo(Schema.Finite, { decode: SchemaGetter.transform(scaled), encode: SchemaGetter.transform(unscaled) }));
    return {
        read: decoded(key, Schema.decodeUnknownOption(codec), o?.min === undefined ? "a number" : `a number of at least ${o.min}`),
        write: (m) => {
            const v = m[key];
            return typeof v !== "number" ? undefined : unscaled(v);
        }
    };
};
const decodeBoolean = /*#__PURE__*/ Schema.decodeUnknownOption(Schema.Boolean);
const decodeString = /*#__PURE__*/ Schema.decodeUnknownOption(Schema.String);
/**
 * A boolean front-matter field for `key`; read as `omitWhen`, it leaves the model as it is. Any other value than true
 * or false is a warning, and the model keeps its default.
 */
export const bool = (key, omitWhen) => {
    const read = decoded(key, decodeBoolean, "true or false");
    return {
        read: (m, v, report, path) => (omitWhen !== undefined && v === omitWhen ? m : read(m, v, report, path)),
        write: (m) => m[key]
    };
};
/** A string front-matter field for `key`. Any other value is a warning, and the model keeps its default. */
export const str = (key) => ({
    read: decoded(key, decodeString, "a string"),
    write: (m) => m[key]
});
/**
 * A front-matter field for `key` that takes one of `values`; `def`, the default, leaves the model as it is, and any
 * other value is a warning that names the values, the model keeping its default.
 */
export const oneOf = (key, values, def) => {
    const decode = Schema.decodeUnknownOption(Schema.Literals(values));
    const takes = `one of ${Array.join(Array.dedupe(def === undefined ? values : [...values, def]), ", ")}`;
    return {
        read: (m, v, report, path) => Option.match(decode(v), {
            onNone: () => (def !== undefined && v === def ? m : mistyped(m, report, path, takes, v)),
            onSome: (hit) => ({ ...m, [key]: hit })
        }),
        write: (m) => m[key]
    };
};
