/**
 * Railroad, part 4 of 4: the Mermaid grammar and codec in four notations (`railroad-beta`, `railroad-ebnf-beta`,
 * `railroad-abnf-beta`, `railroad-peg-beta`). Zero-throw recursive-descent parser via `cx.fail`.
 *
 * Portions ported from Pele 1.13.0 (src/diagrams/railroad/ebnf.ts, abnf.ts, peg.ts, ir.ts), Copyright (c) 2026
 * kepano, MIT License; the licence's text is in test/corpus/LICENSE-pele.
 *
 * @since 1.0.0
 */
import * as R from "@effect-diagram/core/kit/Mermaid";
import * as Mermaid from "@effect-diagram/core/Mermaid";
import * as Grammar from "@effect-diagram/grammar/Grammar";
import * as Array from "effect/Array";
import * as Option from "effect/Option";
import * as String from "effect/String";
import { Railroad } from "./index.js";
// dprint-ignore: tables
const KEYWORDS = {
    railroad: "railroad-beta", ebnf: "railroad-ebnf-beta", abnf: "railroad-abnf-beta", peg: "railroad-peg-beta"
};
const META = /^(?:title(?:\s+(.*))?|accTitle\s*:\s*(.*)|accDescr\s*(?::\s*(.*)|\{([^}]*)\}))$/s;
const WS = /\s+/y;
const PCT = /%%[^\n]*/y;
const STR = /"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'/y;
const ID = /[A-Za-z_][\w-]*/y;
const BLOCK = /\/\*[\s\S]*?\*\//y;
// dprint-ignore: each notation's tokens, in order; "" is skipped, "=" names the token by its text
const SPECS = {
    railroad: [["", WS], ["", PCT], ["", BLOCK], ["str", STR], ["id", ID], ["=", /[=;(),]/y]],
    ebnf: [
        ["", WS], ["", PCT], ["", /\(\*[\s\S]*?\*\)/y], ["", BLOCK],
        ["special", /\?(?=[^?;]*[^?\s;][^?;]*\?)[^?;]*\?/y], ["str", STR], ["id", ID], ["=", /::=|[=;|,()[\]{}?*+-]/y]
    ],
    abnf: [
        ["", WS], ["", PCT], ["", /;[ \t]*[^\s][^\n]*/y], ["str", /"[^"\n]*"/y],
        ["num", /%[xXdDbB][0-9A-Fa-f]+(?:-[0-9A-Fa-f]+|(?:\.[0-9A-Fa-f]+)+)?/y],
        ["rep", /\d*\*\d*|\d+/y], ["id", /[A-Za-z][A-Za-z0-9-]*/y], ["=", /[=/()[\];]/y]
    ],
    peg: [["", WS], ["", PCT], ["", /#[^\n]*/y], ["str", STR], ["id", ID], ["=", /<-|[;/&!?*+().]/y]]
};
const scan = (src, specs) => {
    const out = [];
    for (let at = 0; at < src.length;) {
        let hit = { k: "bad", v: src[at] ?? "", at };
        for (const [k, re] of specs) {
            re.lastIndex = at;
            const m = re.exec(src);
            if (m === null || m[0] === "")
                continue;
            hit = { k: k === "=" ? m[0] : k, v: m[0], at };
            break;
        }
        if (hit.k !== "")
            out.push(hit);
        at += hit.v.length;
    }
    return out;
};
const ESCAPES = { n: "\n", r: "\r", t: "\t" };
const unescape = (q) => R.unescape(String.slice(q, 1, -1), ESCAPES, true);
const seq = (elements) => elements.length === 1 && elements[0] !== undefined ? elements[0] : { type: "sequence", elements };
const choice = (alternatives) => alternatives.length === 1 && alternatives[0] !== undefined ? alternatives[0] : { type: "choice", alternatives };
const optional = (element) => ({ type: "optional", element });
const times = (element, min, max) => max === undefined ? { type: "repetition", element, min } : { type: "repetition", element, min, max };
const suffixed = (n, op) => (op === "?" ? optional(n) : times(n, op === "+" ? 1 : 0));
const cursor = (toks, cx) => {
    let i = 0;
    let bad = false;
    const fail = (message) => {
        if (!bad)
            cx.fail(message);
        bad = true;
        return undefined;
    };
    const is = (...ks) => !bad && ks.includes(toks[i]?.k ?? "");
    const take = (...ks) => {
        if (bad)
            return undefined;
        if (ks.length > 0 && !is(...ks))
            return fail(`expected ${Array.join(ks, " or ")}, found ${toks[i]?.v ?? "the end"}`);
        return toks[i++]?.v ?? "";
    };
    return { is, take, fail, failed: () => bad, done: () => i >= toks.length };
};
const alternation = (c, bar, starts, item) => {
    const alts = [];
    do {
        const items = [];
        while (c.is(...starts)) {
            const next = item();
            if (next === undefined)
                return undefined;
            items.push(next);
        }
        alts.push(seq(items));
    } while (c.is(bar) && c.take() !== undefined);
    return c.failed() ? undefined : choice(alts);
};
const ebnf = (c) => {
    const starts = ["str", "id", "special", "(", "[", "{"];
    const primary = () => {
        const k = c.take(...starts);
        if (k === undefined)
            return undefined;
        if (String.startsWith(k, "\"") || String.startsWith(k, "'"))
            return { type: "terminal", value: unescape(k) };
        if (String.startsWith(k, "?"))
            return { type: "special", text: String.trim(String.slice(k, 1, -1)) };
        if (!String.includes("([{", k))
            return { type: "nonterminal", name: k };
        const inner = def();
        if (inner === undefined || c.take(k === "(" ? ")" : k === "[" ? "]" : "}") === undefined)
            return undefined;
        return k === "[" ? optional(inner) : k === "{" ? times(inner, 0) : inner;
    };
    const term = () => {
        let n = primary();
        if (n === undefined)
            return undefined;
        if (c.is("-") && c.take() !== undefined) {
            const rhs = primary();
            if (rhs === undefined)
                return undefined;
            n = seq([n, { type: "terminal", value: "-" }, rhs]);
        }
        while (c.is("?", "*", "+"))
            n = suffixed(n, c.take() ?? "?");
        if (c.is(","))
            c.take();
        return n;
    };
    const def = () => alternation(c, "|", starts, term);
    return def();
};
/** A node repeated as `rep` counts: `n` exactly n times, `a*b` from a to b times (no a: 0; no b: no limit). */
const counted = (n, rep) => {
    if (rep === undefined)
        return n;
    const [min, max] = Option.match(String.indexOf(rep, "*"), {
        onNone: () => [Number.parseInt(rep, 10), Number.parseInt(rep, 10)],
        onSome: (star) => [
            star === 0 ? 0 : Number.parseInt(rep, 10),
            star < rep.length - 1 ? Number.parseInt(String.slice(rep, star + 1), 10) : undefined
        ]
    });
    return min === 0 && max === 1 ? optional(n) : times(n, min, max);
};
const abnf = (c) => {
    const starts = ["rep", "str", "num", "id", "(", "["];
    const element = () => {
        const rep = c.is("rep") ? c.take() : undefined;
        const k = c.take("str", "num", "id", "(", "[");
        if (k === undefined)
            return undefined;
        if (k !== "(" && k !== "[") {
            return counted(String.startsWith(k, "\"") || String.startsWith(k, "%")
                ? { type: "terminal", value: String.startsWith(k, "\"") ? String.slice(k, 1, -1) : k }
                : { type: "nonterminal", name: k }, rep);
        }
        const inner = alternation(c, "/", starts, element);
        if (inner === undefined || c.take(k === "(" ? ")" : "]") === undefined)
            return undefined;
        return counted(k === "[" ? optional(inner) : inner, rep);
    };
    return alternation(c, "/", starts, element);
};
const shown = (n) => n.type === "terminal" ? `"${n.value}"` : n.type === "nonterminal" ? n.name : n.type === "special" ? n.text : "(...)";
const peg = (c) => {
    const starts = ["&", "!", "str", "id", ".", "("];
    const prefix = () => {
        const op = c.is("&", "!") ? c.take() : undefined;
        const k = c.take("str", "id", ".", "(");
        if (k === undefined)
            return undefined;
        let n = k === "."
            ? { type: "special", text: "." }
            : k === "("
                ? def()
                : String.startsWith(k, "\"") || String.startsWith(k, "'")
                    ? { type: "terminal", value: unescape(k) }
                    : { type: "nonterminal", name: k };
        if (n === undefined || (k === "(" && c.take(")") === undefined))
            return undefined;
        if (c.is("?", "*", "+"))
            n = suffixed(n, c.take() ?? "?");
        return op === undefined ? n : { type: "special", text: op + shown(n) };
    };
    const def = () => alternation(c, "/", starts, prefix);
    return def();
};
const leafCtor = (f, c) => {
    const raw = c.take("str");
    if (raw === undefined || c.take(")") === undefined)
        return undefined;
    const s = unescape(raw);
    return f === "terminal" ? { type: f, value: s } : f === "nonterminal" ? { type: f, name: s } : { type: f, text: s };
};
const constructors = (c) => {
    const call = () => {
        const f = c.take("id");
        if (f === undefined || c.take("(") === undefined)
            return undefined;
        if (f === "terminal" || f === "nonterminal" || f === "special")
            return leafCtor(f, c);
        const first = call();
        if (first === undefined)
            return undefined;
        const args = [first];
        while (c.is(",") && c.take() !== undefined) {
            const next = call();
            if (next === undefined)
                return undefined;
            args.push(next);
        }
        if (c.take(")") === undefined)
            return undefined;
        if (f === "sequence")
            return seq(args);
        if (f === "choice")
            return choice(args);
        if (args.length > 1 || !["optional", "zeroOrMore", "oneOrMore"].includes(f)) {
            return c.fail(`${f}(...) is not one of Mermaid's railroad constructors`);
        }
        return f === "optional" ? optional(first) : times(first, f === "oneOrMore" ? 1 : 0);
    };
    return call();
};
const PARSE = { railroad: constructors, ebnf, abnf, peg };
const NOTATIONS = ["railroad", "ebnf", "abnf", "peg"];
const notationOf = (keyword) => {
    const word = String.toLowerCase(keyword);
    return Option.getOrElse(Array.findFirst(NOTATIONS, (n) => KEYWORDS[n] === word), () => "ebnf");
};
const header = {
    pattern: "{kw}",
    slots: { kw: { _tag: "Word", of: /*#__PURE__*/ Array.map(NOTATIONS, (n) => KEYWORDS[n]) } },
    read: (m, v) => ({ ...m, notation: notationOf(globalThis.String(v["kw"])) })
};
const statement = /*#__PURE__*/ R.stmt((m, raw, cx) => {
    const t = String.trim(raw);
    const meta = META.exec(t);
    if (meta !== null && m.rules.length === 0) {
        const [, title, acc, said, block] = meta;
        if (said !== undefined || block !== undefined)
            return { ...m, description: String.trim(said ?? block ?? "") };
        const q = String.trim(title ?? acc ?? "");
        const quoted = /^(["']).*\1$/s.test(q) && q.length > 1;
        return { ...m, title: quoted ? (m.notation === "abnf" ? String.slice(q, 1, -1) : unescape(q)) : q };
    }
    const notation = m.notation ?? "ebnf";
    const c = cursor(scan(t, SPECS[notation]), cx);
    const name = c.take("id");
    if (name === undefined)
        return;
    if (c.take(...(notation === "peg" ? ["<-"] : notation === "ebnf" ? ["=", "::="] : ["="])) === undefined)
        return;
    const definition = PARSE[notation](c);
    if (definition === undefined || c.take(";") === undefined)
        return;
    if (!c.done())
        return cx.fail(`expected the end of the rule ${name}`);
    const id = R.uniqueId(new Set(Array.map(m.rules, (r) => r.id)), name);
    return { ...m, rules: [...m.rules, { id, name, definition }] };
});
const lines = (text) => {
    const raw = String.split(text, /\r?\n/);
    const out = [];
    let i = 0;
    for (; i < raw.length; i++) {
        const start = i;
        const t = String.trim(raw[i] ?? "");
        if (t === "" || String.startsWith(t, "%%"))
            continue;
        if (out.length > 0 && !/^(?:title(?:\s|$)|accTitle\s*:|accDescr\s*[:{])/.test(t))
            break;
        let s = raw[i] ?? "";
        if (/^\s*accDescr\s*\{/.test(s)) {
            while (!String.includes(s, "}") && i + 1 < raw.length)
                s += "\n" + raw[++i];
        }
        out.push({ line: start + 1, endLine: i + 1, text: s });
    }
    const rest = Array.join(raw.slice(i), "\n");
    // pattern-exception: PAT-04 — a statement's line, counted twice a statement (bench: parse of 5e.3's types 1.027 with this and three more regex calls through effect/String, 1.013 native)
    // oxlint-disable-next-line effecttsgo/prefer-effect-string
    const lineAt = (at) => i + 1 + (String.slice(rest, 0, at).match(/\n/g)?.length ?? 0);
    let from;
    for (const tok of scan(rest, SPECS[notationOf(String.trim(out[0]?.text ?? ""))])) {
        from ??= tok.at;
        if (tok.k !== ";")
            continue;
        out.push({ line: lineAt(from), endLine: lineAt(tok.at), text: String.slice(rest, from, tok.at + 1) });
        from = undefined;
    }
    if (from !== undefined)
        out.push({ line: lineAt(from), endLine: lineAt(rest.length), text: String.slice(rest, from) });
    return out;
};
const PREDICATE = /^[!&](?:"(?:[^"\\]|\\.)*"|[A-Za-z_][\w-]*)$/;
const NUMVAL = /^%[xXdDbB][0-9A-Fa-f]+(?:-[0-9A-Fa-f]+|(?:\.[0-9A-Fa-f]+)+)?$/;
const count = (min, max) => max === undefined ? `${min === 0 ? "" : min}*` : min === max ? `${min}` : `${min === 0 ? "" : min}*${max}`;
const formatDef = (notation, lossy) => {
    const bar = notation === "ebnf" ? " | " : " / ";
    const group = (s, level, at) => (level >= at ? `( ${s} )` : s);
    const writeTerminal = (value) => {
        if (notation !== "abnf") {
            return notation === "railroad"
                ? `terminal(${R.escapeQuote(value)})`
                : R.escapeQuote(value);
        }
        if (String.includes(value, "\"") || String.includes(value, "\n"))
            lossy(`the terminal ${value} has no ABNF string`);
        return NUMVAL.test(value) ? value : `"${String.replace(value, /["\n]/g, "")}"`;
    };
    const writeSpecial = (text, level) => {
        if (notation === "railroad")
            return `special(${R.escapeQuote(text)})`;
        if (notation === "ebnf")
            return `? ${text} ?`;
        if (notation === "peg" && (text === "." || PREDICATE.test(text)))
            return level === 3 ? `(${text})` : text;
        lossy(`the special ${text} is written as a terminal`);
        return notation === "abnf" ? `"<${String.replace(text, /["\n]/g, "")}>"` : R.escapeQuote(text);
    };
    const writeList = (items, level, at, name, sep) => notation === "railroad"
        ? `${name}(${Array.join(Array.map(items, (e) => write(e, 0)), ", ")})`
        : items.length === 1 && items[0] !== undefined
            ? write(items[0], level)
            : group(Array.join(Array.map(items, (e) => write(e, at)), sep), level, at);
    const writeRep = (element, min, max, level) => {
        if (notation === "abnf")
            return `${count(min, max)}${write(element, 3)}`;
        if (min === 1 && max === 1)
            return write(element, level);
        if (max !== undefined || min > 1)
            lossy(`a count of ${min} to ${max ?? "any"} is written as one or more`);
        if (notation === "railroad")
            return `${min === 0 ? "zeroOrMore" : "oneOrMore"}(${write(element, 0)})`;
        if (notation === "ebnf" && min === 0)
            return `{ ${write(element, 0)} }`;
        return `${write(element, 3)}${min === 0 ? "*" : "+"}`;
    };
    const write = (n, level) => {
        if (n.type === "terminal")
            return writeTerminal(n.value);
        if (n.type === "nonterminal")
            return notation === "railroad" ? `nonterminal(${R.escapeQuote(n.name)})` : n.name;
        if (n.type === "special")
            return writeSpecial(n.text, level);
        if (n.type === "sequence")
            return writeList(n.elements, level, 2, "sequence", " ");
        if (n.type === "choice")
            return writeList(n.alternatives, level, 1, "choice", bar);
        if (n.type === "repetition")
            return writeRep(n.element, n.min, n.max, level);
        return notation === "railroad"
            ? `optional(${write(n.element, 0)})`
            : notation === "peg"
                ? `${write(n.element, 3)}?`
                : `[ ${write(n.element, 0)} ]`;
    };
    return (n) => write(n, 0);
};
/** The railroad grammar: the header, the title lines, then a rule a statement. */
export const grammar = /*#__PURE__*/ Grammar.make({
    keyword: "railroad-ebnf-beta",
    aliases: ["railroad-beta", "railroad-abnf-beta", "railroad-peg-beta"],
    ignoreCase: true,
    empty: () => ({ rules: [] }),
    header,
    patterns: [statement],
    lines,
    write: (m, w, report) => {
        const notation = m.notation ?? "ebnf";
        const given = new Set();
        const arrow = notation === "peg" ? "<-" : "=";
        w.block(KEYWORDS[notation], () => {
            if (m.title !== undefined && !String.includes(m.title, "\n"))
                w.line(`title ${m.title}`);
            if (m.description !== undefined)
                w.line(`accDescr {\n${String.replace(m.description, /\}/g, ")")}\n}`);
            for (const r of m.rules) {
                const lossy = (what) => R.lossy({ report }, `${r.name}: ${what}`, `/rules/${r.id}`);
                const id = R.uniqueId(given, r.name);
                if (id !== r.id)
                    lossy(`reads back as ${id}`);
                if (!(notation === "abnf" ? /^[A-Za-z][A-Za-z0-9-]*$/ : /^[A-Za-z_][\w-]*$/).test(r.name)) {
                    lossy("is not a name");
                }
                w.line(`${r.name} ${arrow} ${formatDef(notation, lossy)(r.definition)} ;`);
            }
        });
    }
});
export const mermaid = /*#__PURE__*/ Mermaid.make(Railroad, grammar);
