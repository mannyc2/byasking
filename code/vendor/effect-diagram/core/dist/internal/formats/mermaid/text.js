/**
 * Shared text, safe entity decoding (S4), quoting, decimal formatting, slugging, grouping and diagnostic helpers.
 */
import * as Problem from "@effect-diagram/doc/Problem";
import * as Array from "effect/Array";
import * as Number from "effect/Number";
import * as Predicate from "effect/Predicate";
import * as Record from "effect/Record";
import * as String from "effect/String";
/** An unset field of type `T`, for a state's initializer: `{ title: opt<string>() }`. */
export const opt = () => undefined;
/** A writable array of `T`, for a state's initializer. */
export const arr = (...xs) => xs;
const ENTITIES = { quot: "\"", amp: "&", lt: "<", gt: ">", nbsp: " ", apos: "'" };
const PLAIN = /^[\p{L}\p{N}_.][\p{L}\p{N}_.-]*$/u;
const entity = (all, e) => (Record.has(ENTITIES, e) ? (ENTITIES[e] ?? all) : all);
/** Decodes a Unicode scalar code point, returning `fallback` for out-of-range or surrogate values (S4). */
export const safeCodePoint = (cp, fallback) => globalThis.Number.isInteger(cp) && cp >= 0 && cp <= 0x10FFFF &&
    !(Number.between(cp, { minimum: 55296, maximum: 57343 }))
    ? globalThis.String.fromCodePoint(cp)
    : fallback;
/**
 * `s` with each match of `re` replaced by what `by` makes of it and its groups: `String.prototype.replace` with a
 * replacer, which effect/String's `replace` does not take. The kit's and the types' one place to call it.
 */
export const replaceWith = (s, re, by) => 
// pattern-exception: PAT-04 — a replacer function (no Effect form: String.replace takes no replacer function)
// oxlint-disable-next-line effecttsgo/prefer-effect-string
s.replace(re, by);
/** Strips outer quotes and markdown backticks, turns `<br>` into `\n`, and decodes `#entity;` safely (S4). */
export const clean = (raw) => {
    let t = String.trim(raw);
    // The outer quotes and backticks by index: this runs on every label read.
    if (t.length > 1 && t[0] === "\"" && t[t.length - 1] === "\"")
        t = String.slice(t, 1, -1);
    if (t.length > 1 && t[0] === "`" && t[t.length - 1] === "`")
        t = String.slice(t, 1, -1);
    return replaceWith(String.replace(t, /<br\s*\/?>/gi, "\n"), /#(\w+);/g, (all, e = "") => /^\d+$/.test(e) ? safeCodePoint(globalThis.Number(e), all) : entity(all, e));
};
/** `clean` plus HTML/XML `&nbsp;` / `&#123;` entities (used by `block`). */
export const cleanXml = (raw) => replaceWith(clean(raw), /&(#\d+|nbsp|amp|lt|gt|quot|apos);/g, (all, e = "") => String.startsWith(e, "#") ? safeCodePoint(globalThis.Number(String.slice(e, 1)), all) : entity(all, e));
/** Quotes a label for Mermaid: markdown backticks on emphasis, quotes and `#` as entities. */
export const quote = (s) => {
    const t = String.replace(String.replace(s, /#(?=\w+;)/g, "#35;"), /"/g, "#quot;");
    return /\*\*|(^|\s)_\S/.test(s) ? `"\`${t}\`"` : `"${String.replace(t, /\n/g, "<br>")}"`;
};
/** A label quoted as the chart grammars write it: backslashes and quotes escaped with `\`. */
export const chartQuote = (s) => `"${String.replace(String.replace(s, /\\/g, "\\\\"), /"/g, "\\\"")}"`;
/** `chartQuote` with line breaks written as `\n`. */
export const escapeQuote = (s) => `"${String.replace(String.replace(String.replace(s, /\\/g, "\\\\"), /"/g, "\\\""), /\n/g, "\\n")}"`;
/** No escape but `\x` for `x`. */
const PLAIN_ESCAPES = {};
/**
 * `s` with each `\x` escape undone: `x` as `escapes` maps it (`{ n: "\n" }`), else `x` itself. A `\` before a
 * line break stays as it is unless `breaks`.
 */
export const unescape = (s, escapes = PLAIN_ESCAPES, breaks = false) => String.includes(s, "\\") ? replaceWith(s, breaks ? /\\(.)/gs : /\\(.)/g, (_, c = "") => escapes[c] ?? c) : s;
/**
 * The text inside quotes, its `\` escapes undone (`unescape`); text without quotes as it is. Double quotes by default,
 * single ones too as `o.single` says.
 */
export const unquote = (s, o) => {
    if (s.length < 2)
        return s;
    const first = s[0];
    const last = s[s.length - 1];
    const inside = String.slice(s, 1, -1);
    if (first === "'" && last === "'" && o?.single !== undefined) {
        return o.single === "''" ? String.replace(inside, /''/g, "'") : escaped(inside, o);
    }
    return first === "\"" && last === "\"" ? escaped(inside, o) : s;
};
const escaped = (inside, o) => o?.escapes === false ? inside : unescape(inside, o?.escapes ?? PLAIN_ESCAPES, o?.breaks === true);
/** A number written without scientific notation. */
export const written = (v) => {
    const s = globalThis.String(v);
    return !String.includes(s, "e")
        ? s
        : Math.abs(v) >= 1e21
            ? BigInt(v).toString()
            : String.replace(v.toFixed(20), /\.?0+$/, "");
};
/** `<br>` tags, and the spaces round them, as line breaks; trimmed. */
export const brs = (t) => String.trim(String.replace(t, /\s*<br\s*\/?>\s*/gi, "\n"));
/**
 * A writer's label cleaner: text matching `bad`, which Mermaid's line cannot hold (`what` names it), is reported
 * `lossy` and becomes a space; line breaks are written as `<br>`.
 */
export const cleaner = (report) => (t, bad, what) => {
    if (bad.test(t))
        lossy({ report }, `Mermaid holds no ${what} in ${t}`);
    return String.trim(String.replace(String.replace(t, bad, " "), /\s*\n\s*/g, "<br>"));
};
/** A non-empty string without a line break: what fits on one Mermaid line. */
export const oneLine = (s) => s !== undefined && s !== "" && !String.includes(s, "\n");
/**
 * An id from text: each run of characters an id cannot hold becomes `_`, and a leading `-` too; `_` when nothing is
 * left.
 */
export const slug = (s) => String.replace(String.replace(String.trim(s), /[^\p{L}\p{N}_.-]+/gu, "_"), /^-/, "_") || "_";
/** An id from text: each run of other characters becomes `-`, none at either end; `fallback` when nothing is left. */
export const dashSlug = (s, fallback = "x") => String.replace(String.replace(String.trim(s), /[^\p{L}\p{N}_.-]+/gu, "-"), /^-+|-+$/g, "") || fallback;
/** `slug(raw)`, numbered `_2`, `_3`… past the ids already taken, and added to them. */
export const uniqueId = (ids, raw) => {
    let id = slug(raw);
    for (let k = 2, first = id; ids.has(id); k++)
        id = `${first}_${k}`;
    ids.add(id);
    return id;
};
/**
 * A part's id from a word that may be quoted: the word itself when it is a plain id, else a slug of it with the text
 * kept as its label (`fallback` when the slug is empty).
 */
export const idOf = (raw, fallback) => {
    const text = String.startsWith(raw, "\"") ? String.slice(raw, 1, -1) : raw;
    if (PLAIN.test(text))
        return { id: text };
    return {
        id: String.replace(String.replace(text, /[^\p{L}\p{N}_.-]+/gu, "_"), /^[_.-]+|_+$/g, "") || fallback,
        label: text
    };
};
/** `o` without its undefined values, or undefined when none is left. */
export const defined = (o) => {
    const given = Record.filter(o, Predicate.isNotUndefined);
    return Record.isEmptyRecord(given) ? undefined : given;
};
/** `list`'s items grouped by `key`, in order. */
export const groupBy = (list, key) => Array.reduce(list, new Map(), (out, a) => {
    const k = key(a);
    const group = out.get(k);
    if (group === undefined)
        out.set(k, [a]);
    else
        group.push(a);
    return out;
});
/** Where the trailing run of items that `held` holds for starts: `list.length` when the last item is not held. */
export const tail = (list, held) => {
    let cut = list.length;
    for (let a = list[cut - 1]; cut > 0 && a !== undefined && held(a); a = list[cut - 1])
        cut--;
    return cut;
};
/**
 * Reports that the text loses something on the way (`lossy`, a warning), at the pointer `at` and the span when given.
 */
export const lossy = (cx, message, at = "", span) => cx.report(Problem.make("lossy", at, message, span ? { span } : {}));
/** Reports what the reader cannot take (`unsupported`, an error), at the pointer `at`. */
export const unsupported = (report, message, at = "") => report(Problem.make("unsupported", at, message, { severity: "error" }));
/** Reports what the reader drops (`unsupported`, a warning), at the pointer `at`. */
export const warn = (cx, message, at = "") => cx.report(Problem.make("unsupported", at, message));
/** Fails the line being read: `expected <what>`. */
export const expected = (cx, what) => {
    cx.fail(`expected ${what}`);
    return undefined;
};
