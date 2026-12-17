/**
 * The plain half of `Grammar`: compiled line patterns, logical lines, zero-throw reading with typed state `S`,
 * `cx.fail`, `cx.track`, `Block.body`, line-1 `header` precedence, declarative `front`, and `Writer` output.
 */
import * as Problem from "@effect-diagram/doc/Problem";
import * as Array from "effect/Array";
import { pipe } from "effect/Function";
import * as Match from "effect/Match";
import * as Option from "effect/Option";
import * as Order from "effect/Order";
import * as Predicate from "effect/Predicate";
import * as Record from "effect/Record";
import * as RegExp from "effect/RegExp";
import * as String from "effect/String";
import { INLINE, TypeId } from "./grammarTypes.js";
/** A double-quoted string, its backslash escapes and all. */
const QUOTED = "\"(?:[^\"\\\\]|\\\\.)*\"";
const SOURCE = {
    Id: "([\\p{L}\\p{N}_.][\\p{L}\\p{N}_.\\-]*)",
    Label: `(${QUOTED}|[^\\s"][^"]*?)`,
    Number: "(-?\\d+(?:\\.\\d+)?)",
    Date: "(\\d{4}-\\d{2}-\\d{2})",
    Rest: "(.*?)"
};
/** A word in an alternation: whole when it starts with a letter and ends in a word character (`end`, not `endless`). */
const whole = (w) => RegExp.escape(w) + (/^\p{L}.*[\p{L}\p{N}_]$/u.test(w) ? "(?![\\p{L}\\p{N}_])" : "");
/** Longer words first, so that an alternation never stops at a word that begins a longer one. */
const longestFirst = /*#__PURE__*/ Order.mapInput(
/*#__PURE__*/ Order.flip(Order.Number), (w) => w.length);
/** A date format's tokens as digits: `YYYY` four, `MM`, `DD`, `HH`, `mm` and `ss` two, a lone `M`, `D` or `H` one or two. */
const dateSource = (format) => pipe(RegExp.escape(format), String.replace(/YYYY/g, "\\d{4}"), String.replace(/MM|DD|HH|mm|ss/g, "\\d{2}"), String.replace(/[MDH]/g, "\\d{1,2}"));
const source = (slot) => Match.valueTags(slot, {
    Word: ({ of }) => `(${Array.join(Array.map(Array.sort(of, longestFirst), whole), "|")})`,
    Date: ({ format }) => (format === undefined ? SOURCE.Date : `(${dateSource(format)})`),
    Id: () => SOURCE.Id,
    Label: () => SOURCE.Label,
    Number: () => SOURCE.Number,
    Rest: () => SOURCE.Rest
});
/** Each pattern's compiled forms, by case and semicolon handling: four at most, made on first use. */
const compiled = /*#__PURE__*/ new WeakMap();
/** A slot in a pattern's text, `{name}` or `{name:Tag}`; and the same for `split`, which keeps it as a piece. */
const SLOT = /^\{([A-Za-z_$][\w$]*)(?::([A-Za-z]+))?\}$/;
const PIECES = /(\{[A-Za-z_$][\w$]*(?::[A-Za-z]+)?\})/;
const isInline = (tag) => Array.contains(INLINE, tag);
/**
 * The slot a piece of a pattern is, by name: the spec's own, else its tag's (`{n:Number}`), else (`{name}`, no tag) the
 * rest of the line. A tag that names no inline slot is none: `make` refuses the pattern (`unknownTags`) before it reads.
 */
const slotOf = (slots, piece) => Option.map(Option.fromNullOr(SLOT.exec(piece)), ([, name = "", tag = "Rest"]) => [
    name,
    Option.getOrElse(Record.get(slots, name), () => ({ _tag: isInline(tag) ? tag : "Rest" }))
]);
/** The `{name:Tag}` pieces of a pattern whose tag names no inline slot and whose name the spec's `slots` lacks. */
const unknownTags = (pattern) => Array.filter(String.split(pattern.pattern, PIECES), (piece) => {
    const [, name = "", tag] = SLOT.exec(piece) ?? [];
    return tag !== undefined && !isInline(tag) && !Record.has(pattern.slots ?? {}, name);
});
/**
 * A literal piece of a pattern as a regex: escaped, with a run of spaces `\s+` between two word characters (a slot
 * counts as one) and `\s*` elsewhere.
 */
const literal = (pieces, i) => {
    const words = String.split(pieces[i] ?? "", /(\s+)/);
    return Array.join(Array.map(words, (w, j) => {
        if (!/^\s+$/.test(w))
            return RegExp.escape(w);
        const before = words[j - 1] || pieces[i - 1] || "";
        const after = words[j + 1] || pieces[i + 1] || "";
        return /[\w}]$/.test(before) && /^[\w{]/.test(after) ? "\\s+" : "\\s*";
    }), "");
};
/** A label's text: inside its quotes with its escapes undone when quoted, else as written. */
const unquote = (raw) => /^".*"$/s.test(raw) ? String.replace(String.slice(raw, 1, -1), /\\(.)/g, "$1") : raw;
/** A word as the pattern spells it, matched without case. */
const spelled = (of, raw) => {
    const lower = String.toLowerCase(raw);
    return Option.getOrElse(Array.findFirst(of, (w) => String.toLowerCase(w) === lower), () => raw);
};
/** Text as it is: a function of this module's own, not Function.identity, which every caller shares (parse 0.5%). */
const asIs = (raw) => raw;
/** How a slot's matched text reads: a number, a label unquoted, a word as the pattern spells it; else as written. */
const reader = (slot, ic) => Match.valueTags(slot, {
    Number: () => (raw) => Number(raw),
    Label: () => unquote,
    Word: ({ of }) => (ic ? (raw) => spelled(of, raw) : asIs),
    Id: () => asIs,
    Date: () => asIs,
    Rest: () => asIs
});
const compile = (pattern, ic, semi) => {
    const key = (ic ? 2 : 0) + (semi ? 1 : 0);
    const known = compiled.get(pattern);
    const hit = known?.[key];
    if (hit !== undefined)
        return hit;
    const pieces = String.split(pattern.pattern, PIECES);
    const slotted = Array.map(pieces, (piece) => slotOf(pattern.slots ?? {}, piece));
    const body = Array.join(Array.map(slotted, (slot, i) => Option.match(slot, { onNone: () => literal(pieces, i), onSome: ([, s]) => source(s) })), "");
    const out = {
        regex: new RegExp.RegExp(`^\\s*${body}\\s*${semi ? ";?\\s*" : ""}$`, ic ? "sui" : "su"),
        slots: Array.map(Array.getSomes(slotted), ([name, slot]) => [name, reader(slot, ic)]),
        lead: /^[!-~]*/.exec(String.trimStart(Array.headNonEmpty(pieces)))?.[0] ?? ""
    };
    compiled.set(pattern, Object.assign(known ?? [], { [key]: out }));
    return out;
};
const frontOf = (s) => {
    const front = s["mermaid/front"];
    return Predicate.isObject(front) ? front : {};
};
// pattern-exception: PAT-04 — the reader's line loop (bench: parse, 400 runs, 14.3 ms a run, 16.1 on effect/String)
/* oxlint-disable effecttsgo/prefer-effect-string, effecttsgo/prefer-effect-array */
/** A trimmed line's values by slot name, when the pattern matches it. */
const match = (pattern, line, ic, semi) => {
    const { lead, regex, slots } = compile(pattern, ic, semi);
    const head = line.slice(0, lead.length);
    const near = head === lead || (ic && (/[^\0-\x7f]/.test(head) || head.toLowerCase() === lead.toLowerCase()));
    const m = near ? regex.exec(line) : null;
    if (m === null)
        return Option.none();
    const values = {};
    slots.forEach(([name, read], i) => {
        const raw = m[i + 1];
        if (raw !== undefined)
            values[name] = read(raw.trim());
    });
    return Option.some(values);
};
/** Whether a `"` or `{` stays open, respecting `\"`/`\\` escapes and `%%` comments outside quotes. */
const open = (s) => {
    if (!s.includes("\"") && !s.includes("{"))
        return false;
    let quoted = false;
    let braces = 0;
    for (let i = 0; i < s.length; i++) {
        const c = s[i];
        if (quoted && c === "\\")
            i++;
        else if (c === "\"")
            quoted = !quoted;
        else if (!quoted && c === "%" && s[i + 1] === "%") {
            const nl = s.indexOf("\n", i + 2);
            if (nl < 0)
                break;
            i = nl;
        }
        else if (!quoted && c === "{")
            braces++;
        else if (!quoted && c === "}")
            braces--;
    }
    return quoted || braces > 0;
};
/** Logical lines: one runs on while a quote or `{` is open, at most 50 lines more. */
export const lines = (text) => {
    const raw = text.split(/\r?\n/);
    const out = [];
    for (let i = 0; i < raw.length; i++) {
        const start = i;
        let t = raw[i] ?? "";
        while (open(t) && !t.trimStart().startsWith("%%") && i + 1 < raw.length && i - start < 50)
            t += "\n" + raw[++i];
        out.push({ line: start + 1, text: t, endLine: i + 1 });
    }
    return out;
};
/** A logical line's span: from its first non-blank character to the end of its last line. */
const spanOf = (l) => {
    const col = l.column ?? 1;
    return {
        line: l.line,
        column: col + l.text.length - l.text.trimStart().length,
        endLine: l.endLine,
        endColumn: col + (l.text.split("\n").at(-1) ?? "").length
    };
};
/** The header pattern, its keyword slot taking `keywords` instead when a `withKeyword` grammar gives them. */
const headerOf = (header, keywords) => header && keywords ? { ...header, slots: { ...header.slots, kw: { _tag: "Word", of: keywords } } } : header;
/**
 * Reads `text` line by line with `spec`: the header on the first line, then for each line the innermost open block's
 * close, dividers and body, a block's open line, and the patterns, in that order. A line nothing reads is a `syntax`
 * problem, and so is a block left open at the end.
 */
const run = (spec, initial, done, text, extra, opts) => {
    const problems = [];
    const spans = new Map();
    const opened = [];
    const ic = opts?.ignoreCase ?? spec.ignoreCase === true;
    const semi = spec.lines === undefined;
    const front = frontOf(extra);
    const head = headerOf(spec.header, opts?.keywords);
    let state = initial(front);
    let span = { line: 1, column: 1, endLine: 1, endColumn: 1 };
    let started = false;
    const isClose = (b, t) => {
        const s = t.replace(/\s*;$/, "");
        return s === b.close || (ic && s.toLowerCase() === b.close.toLowerCase());
    };
    const report = (p) => void problems.push(p.span ? p : { ...p, span });
    const syntax = (message) => report(Problem.make("syntax", "", message));
    const fail = (message, o) => {
        const at = o?.span ?? span;
        const more = { severity: "error", span: at, ...(o?.fix === undefined ? {} : { fix: o.fix }) };
        report(Problem.make(o?.code ?? "syntax", "", `line ${at.line}: ${message}`, more));
    };
    const track = (coll, i, at = span) => {
        if (i < 0)
            return;
        const list = spans.get(coll) ?? [];
        spans.set(coll, list);
        list[i] = at;
    };
    /** Gives each element a line added to a collection of the state that line's span, and drops removed ones'. */
    const record = (s, at) => {
        if (!Predicate.isObject(s))
            return;
        // Record.toEntries, not Object.entries: over parse's 400 runs, 0.1 s against 0.33 to 0.45 s.
        for (const [k, v] of Record.toEntries(s)) {
            if (!Array.isArray(v))
                continue;
            const list = spans.get(k) ?? [];
            spans.set(k, list);
            list.length = Math.min(list.length, v.length);
            for (let i = list.length; i < v.length; i++)
                list[i] = at;
        }
    };
    const enclosing = (key, skip = 0) => {
        for (let i = opened.length - 1 - skip; i >= 0; i--) {
            const v = opened[i]?.scope[key];
            if (v !== undefined)
                return v;
        }
        return undefined;
    };
    const cx = () => ({
        blocks: [...opened],
        scope: opened.at(-1)?.scope ?? {},
        enclosing,
        state: extra,
        front,
        report,
        fail,
        track,
        span
    });
    const apply = (next) => {
        if (next !== undefined)
            state = next;
    };
    const readWith = (p, values) => apply(p.read(state, values, cx()));
    const itself = (p) => p;
    /** The first of `list` whose pattern (`of`) reads `t`, and what it reads. */
    const first = (list, of, t) => {
        for (const p of list ?? []) {
            const values = match(of(p), t, ic, semi);
            if (Option.isSome(values))
                return Option.some({ p, values: values.value });
        }
        return Option.none();
    };
    const close = (b) => {
        if (b.closed)
            apply(b.closed(state, cx()));
        opened.pop();
    };
    /** Says why no pattern reads `t`: it closes no open block, it divides a block that is not open, or it does not read. */
    const unread = (t, line) => {
        const blocks = spec.blocks ?? [];
        if (blocks.some((b) => isClose(b, t)))
            return syntax(`line ${line}: ${t} closes no block`);
        if (blocks.some((b) => Option.isSome(first(b.dividers, itself, t)))) {
            return syntax(`line ${line}: ${t.split(/\s/)[0]} is outside the block that takes it`);
        }
        syntax(`line ${line}: does not read: ${t.slice(0, 80)}`);
    };
    const step = (t, line) => {
        const firstLine = !started;
        started = true;
        if (firstLine && head !== undefined) {
            const header = match(head, t, ic, semi);
            if (Option.isSome(header))
                return readWith(head, header.value);
        }
        const top = opened.at(-1);
        if (top && isClose(top.block, t))
            return close(top.block);
        const scoped = Option.orElse(first(top?.block.dividers, itself, t), () => first(top?.block.body, itself, t));
        if (Option.isSome(scoped))
            return readWith(scoped.value.p, scoped.value.values);
        const block = first(spec.blocks, (b) => b.open, t);
        if (Option.isSome(block)) {
            opened.push({ block: block.value.p, values: block.value.values, line, scope: {} });
            return readWith(block.value.p.open, block.value.values);
        }
        const pattern = first(spec.patterns, itself, t);
        if (Option.isSome(pattern))
            return readWith(pattern.value.p, pattern.value.values);
        unread(t, line);
    };
    for (const l of (spec.lines ?? lines)(text)) {
        const t = l.text.trim();
        if (t === "" || t.startsWith("%%"))
            continue;
        span = spanOf(l);
        step(t, l.line);
        record(state, span);
    }
    Array.forEach(Array.reverse(opened), (top) => {
        span = { line: top.line, column: 1, endLine: top.line, endColumn: 1 };
        syntax(`the block opened on line ${top.line} has no ${top.block.close}`);
        close(top.block);
    });
    return { model: done(state, { ...cx(), blocks: [] }), problems, spans };
};
/* oxlint-enable effecttsgo/prefer-effect-string, effecttsgo/prefer-effect-array */
/** A value as a pattern prints it: text as written, a number or boolean as text, anything else as nothing. */
const shown = (u) => Predicate.isString(u) ? u : Predicate.isNumber(u) || Predicate.isBoolean(u) ? globalThis.String(u) : "";
/** A slot anywhere in a pattern's text; `split` keeps its name. */
const SLOT_NAMES = /\{([A-Za-z_$][\w$]*)(?::[A-Za-z]+)?\}/;
/** A pattern's text with each slot's value in its place. */
const format = (p, v) => String.trimEnd(Array.join(Array.map(String.split(p.pattern, SLOT_NAMES), (piece, i) => (i % 2 === 0 ? piece : shown(v[piece]))), ""));
const writer = (out) => {
    let depth = 0;
    const at = (d) => String.repeat("  ", Math.max(0, d));
    const indent = (body) => {
        depth++;
        body();
        depth--;
    };
    return {
        line: (t) => void out.push(`${at(depth)}${t}`),
        divider: (t) => void out.push(`${at(depth - 1)}${t}`),
        indent,
        block: (head, body, close) => {
            out.push(`${at(depth)}${head}`);
            indent(body);
            if (close !== undefined)
                out.push(`${at(depth)}${close}`);
        }
    };
};
const compileFront = (f) => {
    const sections = typeof f.section === "string" ? [f.section] : f.section;
    const primary = sections[0] ?? "";
    return {
        readFront: (m, path, v, report) => Option.match(Option.flatMap(Array.findFirst(sections, (s) => String.startsWith(path, `config.${s}.`)), (s) => Record.get(f.fields, String.slice(path, s.length + 8))), { onNone: () => f.read?.(m, path, v, report), onSome: (field) => field.read(m, v, report, path) }),
        writeFront: (m) => {
            const config = Record.getSomes(Record.map(f.fields, (field) => Option.fromUndefinedOr(field.write?.(m))));
            const extra = f.write?.(m) ?? {};
            if (Record.isEmptyRecord(config))
                return extra;
            const prev = Predicate.isObject(extra["config"]) ? extra["config"] : {};
            const section = Predicate.isObject(prev[primary]) ? prev[primary] : {};
            return { ...extra, config: { ...prev, [primary]: { ...section, ...config } } };
        }
    };
};
/** A model's lines by each pattern's own `print`: the header and the patterns in table order, then the blocks. */
const printed = (spec, model, report) => Array.appendAll(Array.flatMap(spec.header ? [spec.header, ...spec.patterns] : spec.patterns, (p) => Array.map(p.print?.(model, report) ?? [], (v) => format(p, v))), Array.flatMap(spec.blocks ?? [], (b) => Array.flatMap(b.open.print?.(model, report) ?? [], (v) => [format(b.open, v), b.close])));
const printModel = (spec, model, keyword) => {
    const problems = [];
    const report = (p) => void problems.push(p);
    const written = [];
    if (spec.write)
        spec.write(model, writer(written), report);
    const out = Array.join(spec.write || "init" in spec ? written : printed(spec, model, report), "\n");
    return {
        text: keyword !== undefined && String.startsWith(out, spec.keyword)
            ? keyword + String.slice(out, spec.keyword.length)
            : out,
        problems
    };
};
/** Every pattern of a spec: the header, the patterns, and each block's open line, dividers and body. */
const patternsOf = (spec) => [
    ...(spec.header ? [spec.header] : []),
    ...spec.patterns,
    ...Array.flatMap(spec.blocks ?? [], (b) => [b.open, ...(b.dividers ?? []), ...(b.body ?? [])])
];
/**
 * Compiles a `Grammar.Spec<M, S, B>` into an encapsulated `Grammar<M>`. A pattern that names a slot tag no inline slot
 * has (`{n:Nmber}`) and its `slots` do not define is a mistake in the grammar, not in a text it reads: `make` throws
 * on it, once, where the grammar is made, rather than read the slot as the rest of the line.
 */
export const make = (spec) => {
    const unknown = Array.flatMap(patternsOf(spec), (p) => Array.map(unknownTags(p), (tag) => `${tag} in "${p.pattern}"`));
    if (unknown.length > 0) {
        throw new globalThis.Error(`grammar ${spec.keyword}: no inline slot is ${Array.join(unknown, ", ")} (inline: ${Array.join(INLINE, ", ")})`);
    }
    const f = spec.front && compileFront(spec.front);
    const readFront = f
        ? (m, p, v, r) => f.readFront(m, p, v, r) ?? spec.readFront?.(m, p, v, r)
        : spec.readFront;
    const writeFront = f ? f.writeFront : spec.writeFront;
    return {
        [TypeId]: TypeId,
        keyword: spec.keyword,
        ...(spec.aliases ? { aliases: spec.aliases } : {}),
        ...(spec.ignoreCase === undefined ? {} : { ignoreCase: spec.ignoreCase }),
        ...(readFront ? { readFront } : {}),
        ...(writeFront ? { writeFront } : {}),
        _read: (text, extra = {}, opts) => "init" in spec
            ? run(spec, (front) => spec.init({ front }), spec.finish, text, extra, opts)
            : run(spec, spec.empty, (s, c) => (spec.finish ? spec.finish(s, c) : s), text, extra, opts),
        _print: (model, keyword) => printModel(spec, model, keyword)
    };
};
/** Clones a grammar under a different header keyword (used by `swimlane`). */
export const withKeyword = (g, keyword, aliases = []) => ({
    ...g,
    keyword,
    aliases,
    _read: (t, s, o) => g._read(t, s, { ...o, keywords: o?.keywords ?? [keyword, ...aliases] }),
    _print: (m, kw) => g._print(m, kw ?? keyword)
});
/** Reads text, from its front matter when given; the front travels to `init` and patterns as `mermaid/front`. */
export const read = (g) => (t, options) => g._read(t, options?.front === undefined ? {} : { "mermaid/front": options.front }, { ignoreCase: g.ignoreCase });
/** Prints a model via `write` (or each pattern's `print` in table order). */
export const print = (g) => (m) => g._print(m);
