/**
 * Block diagram, part 4 of 4: the Mermaid grammar and codec (`block` / `block-beta`).
 *
 * @since 1.0.0
 */
import * as Array from "effect/Array";
import * as Option from "effect/Option";
import * as R from "@effect-diagram/core/kit/Mermaid";
import * as Mermaid from "@effect-diagram/core/Mermaid";
import * as Grammar from "@effect-diagram/grammar/Grammar";
import * as Record from "effect/Record";
import * as RegExp from "effect/RegExp";
import * as String from "effect/String";
import { BlockDiagram } from "./index.js";
const init = () => ({
    ...R.titled(),
    columns: R.opt(),
    n: 0,
    blocks: R.arr(),
    spans: new Map(),
    byId: new Map(),
    early: new Set(),
    edges: R.arr(),
    rules: R.arr(),
    classes: R.arr()
});
// dprint-ignore: table
const SHAPES = [
    "dbl-circ", "circle", "stadium", "round", "subroutine", "cylinder",
    "parallelogram", "trap-b", "lean-l", "trap-t", "hexagon", "diamond", "odd"
];
const WAYS = ["right", "left", "up", "down", "x", "y"];
const ID = "[\\p{L}\\p{N}_](?:[\\p{L}\\p{N}_.]|-(?=[\\p{L}\\p{N}_]))*";
const NODE = /*#__PURE__*/ (() => new RegExp.RegExp(`(${ID})(?:${Array.join(Array.map(R.BRACKETS, ([o, c]) => `${RegExp.escape(o)}\\s*("[^"]*"|[^"]*?)\\s*${RegExp.escape(c)}`), "|")}|<\\[\\s*("[^"]*"|[^"]*?)\\s*\\]>\\(([\\w\\s,]*)\\))?(?::(\\S*))?`, "uy"))();
const EDGE = /([<xo]?)(?:(--|==|-\.)\s*("[^"]*"|[^\s"-][^"]*?)\s*(-{2,}|={2,}|\.+-)|(-{3,}|-{2}(?=[>xo])|={2,}|-?\.+-))([>xo]?)(?:\s*\|([^|]*)\|)?/y;
const SPACE = /space(?::(\S+))?(?![\p{L}\p{N}_.-])/uy;
const count = (raw, cx) => {
    if (raw === undefined)
        return undefined;
    if (!/^\d+$/.test(raw) || Number(raw) < 1 || Number(raw) > 1000) {
        cx.fail(`expected a span of 1 to 1000, found ":${raw}"`);
        return null;
    }
    return Number(raw) === 1 ? undefined : Number(raw);
};
/** The id of the innermost open block that has one. */
const parentOf = (cx) => cx.enclosing("id");
const named = (s, cx, m, placed) => {
    const id = m[1] ?? "";
    const span = count(m[4 + R.BRACKETS.length], cx);
    if (span === null)
        return undefined;
    let b = s.byId.get(id);
    if (b === undefined || (placed && s.early.has(b))) {
        if (b !== undefined)
            s.blocks.splice(s.blocks.indexOf(b), 1);
        b = b ?? { id };
        const parent = parentOf(cx);
        if (parent === undefined)
            delete b.parent;
        else
            b.parent = parent;
        s.blocks.push(b);
        s.byId.set(id, b);
        s.spans.set(b, cx.span);
        if (placed)
            s.early.delete(b);
        else
            s.early.add(b);
    }
    // Which bracket's group matched: its text is the label, its shape the block's.
    const k = Array.findFirstIndex(R.BRACKETS, (_, i) => m[2 + i] !== undefined);
    const raw = Option.match(k, { onNone: () => m[2 + R.BRACKETS.length], onSome: (i) => m[2 + i] });
    if (raw !== undefined) {
        const label = R.cleanXml(raw);
        if (label !== "" && label !== id)
            b.label = label;
        const shape = Option.flatMap(k, (i) => Array.findFirst(SHAPES, (x) => x === R.BRACKETS[i]?.[2]));
        if (Option.isSome(shape))
            b.shape = shape.value;
        else
            delete b.shape;
    }
    const ways = m[3 + R.BRACKETS.length];
    if (ways !== undefined) {
        b.points = Array.flatMap(Array.map(String.split(ways, ","), (w) => String.trim(w)), (w) => Array.filter(WAYS, (p) => p === w));
    }
    if (span !== undefined)
        b.span = span;
    return b;
};
const edgeOf = (e, from, to) => {
    const [, start = "", , said, close, plain, end = "", piped] = e;
    const line = close ?? plain ?? "";
    const raw = said ?? piped;
    const out = { from, to };
    if (raw !== undefined && R.cleanXml(raw) !== "")
        out.label = R.cleanXml(raw);
    if (String.includes(line, "."))
        out.line = "dotted";
    else if (String.includes(line, "="))
        out.line = "thick";
    if (end === "")
        out.head = "none";
    if (start !== "")
        out.tail = "arrow";
    return out;
};
const items = /*#__PURE__*/ R.stmt((s, text, cx) => {
    const linked = /--|==|-\./.test(text);
    let at = 0;
    let last;
    let edge;
    for (;;) {
        while (/\s/.test(text[at] ?? ""))
            at++;
        if (at >= text.length)
            break;
        EDGE.lastIndex = SPACE.lastIndex = NODE.lastIndex = at;
        const e = last === undefined || edge !== undefined ? null : EDGE.exec(text);
        const gap = e !== null || edge !== undefined ? null : SPACE.exec(text);
        const addSpace = (rawSpan) => {
            const span = count(rawSpan, cx);
            if (span === null)
                return false;
            const parent = parentOf(cx);
            const sp = { kind: "space", ...(span && { span }), ...(parent && { parent }) };
            s.blocks.push(sp);
            s.spans.set(sp, cx.span);
            return true;
        };
        if (e !== null) {
            edge = e;
            at = EDGE.lastIndex;
        }
        else if (gap !== null) {
            if (!addSpace(gap[1]))
                return;
            at = SPACE.lastIndex;
            last = undefined;
        }
        else {
            const n = NODE.exec(text);
            if (n === null)
                return R.expected(cx, `a block, found "${String.slice(text, at, at + 24)}"`);
            at = NODE.lastIndex;
            const b = named(s, cx, n, !linked);
            if (b === undefined)
                return;
            if (edge !== undefined && last?.id !== undefined && b.id !== undefined) {
                cx.track("edges", s.edges.push(edgeOf(edge, last.id, b.id)) - 1);
            }
            last = b;
            edge = undefined;
        }
    }
    if (edge !== undefined)
        R.expected(cx, "a block after the edge");
});
const opened = (anonymous) => ({
    open: {
        pattern: anonymous ? "block" : "block:{rest:Rest}",
        read: (s, v, cx) => {
            NODE.lastIndex = 0;
            const n = anonymous ? undefined : NODE.exec(String.trim(globalThis.String(v["rest"])));
            if (n === null)
                return R.expected(cx, "a group's id");
            const id = n?.[1] ?? `group-${++s.n}`;
            const prior = s.byId.get(id);
            if (prior !== undefined)
                s.blocks.splice(s.blocks.indexOf(prior), 1);
            const parent = parentOf(cx);
            const g = { id, kind: "group", ...(parent && { parent }) };
            s.blocks.push(g);
            s.byId.set(id, g);
            s.spans.set(g, cx.span);
            if (n !== undefined && named(s, cx, n, true) === undefined)
                return;
            cx.scope.id = id;
        }
    },
    close: "end"
});
const columns = /*#__PURE__*/ R.rest("columns", (s, rawRest, cx) => {
    const raw = String.trim(rawRest);
    const c = raw === "auto" ? undefined : count(raw, cx);
    if (c === null)
        return;
    const n = raw === "auto" ? undefined : c ?? 1;
    const g = s.byId.get(parentOf(cx) ?? "");
    if (g === undefined)
        s.columns = n;
    else if (n === undefined)
        delete g.columns;
    else
        g.columns = n;
});
const finish = (s, cx) => {
    for (const [id, name] of s.classes) {
        const b = s.byId.get(id);
        if (b !== undefined)
            R.classify(b, name);
    }
    R.flushSpans(cx, "blocks", s.blocks, (b) => s.spans.get(b));
    return {
        ...R.plainFront(s),
        ...(s.columns === undefined ? {} : { columns: s.columns }),
        blocks: s.blocks,
        edges: s.edges,
        ...(s.rules.length === 0 ? {} : { look: { rules: s.rules } })
    };
};
const OPEN = 
/*#__PURE__*/ (() => Record.fromEntries(Array.map(R.BRACKETS, ([o, c, shape]) => [shape, [o, c]])))();
const textOf = (b) => {
    const said = b.label === undefined ? "" : String.replace(R.quote(b.label), /&/g, "&amp;");
    const [o, c] = OPEN[b.shape ?? "box"] ?? ["[", "]"];
    const words = b.points !== undefined
        ? `<[${said === "" ? "\"\"" : said}]>(${Array.join(b.points, ", ")})`
        : said === "" && b.shape === undefined
            ? ""
            : `${o}${said === "" ? R.quote(b.id ?? "") : said}${c}`;
    return `${b.id ?? ""}${words}${b.span === undefined ? "" : `:${b.span}`}`;
};
const write = (m, w) => w.block("block", () => {
    const ids = new Set(Array.flatMap(m.blocks, (b) => (b.kind === "group" && b.id !== undefined ? [b.id] : [])));
    const inside = (p) => {
        const n = p === undefined
            ? Option.fromNullishOr(m.columns)
            : Option.flatMapNullishOr(Array.findFirst(m.blocks, (b) => b.id === p && b.kind === "group"), (g) => g.columns);
        if (Option.isSome(n))
            w.line(`columns ${n.value}`);
        for (const b of m.blocks) {
            if ((b.parent !== undefined && ids.has(b.parent) ? b.parent : undefined) !== p)
                continue;
            if (b.kind === "group")
                w.block(`block:${textOf(b)}`, () => inside(b.id), "end");
            else if (b.kind === "space")
                w.line(`space${b.span === undefined ? "" : `:${b.span}`}`);
            else
                w.line(textOf(b));
        }
    };
    R.writeDescr(m, w);
    inside(undefined);
    for (const e of m.edges) {
        const [l, r] = e.line === "dotted" ? ["-.", ".-"] : e.line === "thick" ? ["==", "=="] : ["--", "--"];
        const tail = e.tail === "arrow" ? "<" : "";
        const head = e.head === "none" ? "" : ">";
        const plain = e.line === "dotted" ? `-.-${head}` : `${(e.line === "thick" ? "==" : "--") + (head || l[0])}`;
        const op = e.label === undefined ? plain : `${l} ${String.replace(R.quote(e.label), /&/g, "&amp;")} ${r}${head}`;
        w.line(`${e.from} ${tail}${op} ${e.to}`);
    }
    for (const b of m.blocks)
        if (b.class !== undefined && b.id !== undefined)
            w.line(`class ${b.id} ${b.class}`);
    const has = (id) => Array.some(m.blocks, (b) => b.id === id);
    for (const l of R.carry(m.look, (r) => R.ruleLine(r, "blocks", has)).lines)
        w.line(l);
});
/** The block grammar (`header` precedence over `blocks` handles `block` on line 1 cleanly). */
export const grammar = /*#__PURE__*/ Grammar.make({
    keyword: "block",
    aliases: ["block-beta"],
    init,
    header: /*#__PURE__*/ R.header("block", "block-beta"),
    patterns: [
        /*#__PURE__*/ R.accTitle(),
        /*#__PURE__*/ R.accDescr(),
        columns,
        /*#__PURE__*/ R.classDefLine("blocks", (s) => s.rules),
        /*#__PURE__*/ R.styleLine("blocks", (s) => s.rules),
        /*#__PURE__*/ R.classLine((s, id, name) => void s.classes.push([id, name])),
        items
    ],
    blocks: [/*#__PURE__*/ opened(true), /*#__PURE__*/ opened(false)],
    finish,
    writeFront: (m) => R.graphFront(m, "blocks", (id) => Array.some(m.blocks, (b) => b.id === id)),
    write
});
export const mermaid = /*#__PURE__*/ Mermaid.make(BlockDiagram, grammar);
