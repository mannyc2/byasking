/**
 * Sequence, part 4 of 4: the Mermaid grammar and codec (`sequenceDiagram`).
 *
 * @since 1.0.0
 */
import * as R from "@effect-diagram/core/kit/Mermaid";
import * as Mermaid from "@effect-diagram/core/Mermaid";
import * as Problem from "@effect-diagram/doc/Problem";
import * as Grammar from "@effect-diagram/grammar/Grammar";
import * as Color from "@effect-diagram/scene/Color";
import * as Array from "effect/Array";
import * as Yaml from "effect/encoding/Yaml";
import * as Option from "effect/Option";
import * as Predicate from "effect/Predicate";
import * as Record from "effect/Record";
import * as Result from "effect/Result";
import * as String from "effect/String";
import { Sequence } from "./index.js";
import { blockKinds, kinds } from "./model.js";
import { ARROWS, write, writeFront } from "./write.js";
const init = () => ({
    ...R.titled(),
    create: R.opt(),
    participants: R.arr(),
    boxes: R.arr(),
    steps: R.arr(),
    index: new Map(),
    count: new Map(),
    destroy: R.arr()
});
// dprint-ignore: a table
const NAMED = {
    quot: "\"", amp: "&", lt: "<", gt: ">", nbsp: " ", apos: "'", num: "#", semi: ";", colon: ":", infin: "∞",
    hearts: "♥", copy: "©", reg: "®", trade: "™", deg: "°", plusmn: "±", times: "×", divide: "÷", larr: "←", rarr: "→",
    uarr: "↑", darr: "↓", harr: "↔", laquo: "«", raquo: "»", mdash: "—", ndash: "–", hellip: "…", bull: "•", middot: "·",
    euro: "€", pound: "£", yen: "¥", cent: "¢", check: "✓", star: "☆"
};
const entities = (s) => R.replaceWith(s, /#(x[0-9a-f]+|\d+|[a-z]+);/gi, (all, code = "") => /^\d+$/.test(code)
    ? R.safeCodePoint(Number(code), all)
    : /^x/i.test(code)
        ? R.safeCodePoint(Number.parseInt(String.slice(code, 1), 16), all)
        : Record.has(NAMED, code)
            ? (NAMED[code] ?? all)
            : all);
// pattern-exception: PAT-04 — a label's line breaks and lines, for every label read (bench: sequence parse 1.049 with this, the line splitter and the step lookups through Effect, 1.006 all three native)
/* oxlint-disable effecttsgo/prefer-effect-string, effecttsgo/prefer-effect-array */
const words = (raw) => {
    const m = /^\s*(no)?wrap:/i.exec(raw);
    const body = entities((m === null ? raw : raw.slice(m[0].length)).replace(/<br\s*\/?>/gi, "\n"));
    return { text: body.split("\n").map((l) => l.trim()).join("\n").trim(), wrap: m === null ? undefined : !m[1] };
};
/* oxlint-enable effecttsgo/prefer-effect-string, effecttsgo/prefer-effect-array */
// pattern-exception: PAT-04 — every line split at its `;` and `#` (bench: sequence parse 1.049 with this, the label reader and the step lookups through Effect, 1.006 all three native)
/* oxlint-disable effecttsgo/prefer-effect-string, effecttsgo/prefer-effect-array */
const lines = (text) => {
    const out = [];
    const raw = text.split(/\r?\n/);
    for (let i = 0; i < raw.length; i++) {
        const line = raw[i] ?? "";
        if (line.trimStart().startsWith("%%"))
            continue;
        if (/^\s*accDescr\s*\{/i.test(line) && !line.includes("}")) {
            let j = i;
            while (j + 1 < raw.length && !(raw[j] ?? "").includes("}"))
                j++;
            out.push({ line: i + 1, endLine: j + 1, text: raw.slice(i, j + 1).join("\n") });
            i = j;
            continue;
        }
        let from = 0;
        for (const m of line.matchAll(/#(?:x[0-9a-f]+|\d+|[a-z]+);|#|;/gi)) {
            if (m[0].length > 1)
                continue;
            out.push({ line: i + 1, column: from + 1, endLine: i + 1, text: line.slice(from, m.index) });
            from = m[0] === "#" ? Infinity : m.index + 1;
            if (from === Infinity)
                break;
        }
        if (from <= line.length)
            out.push({ line: i + 1, column: from + 1, endLine: i + 1, text: line.slice(from) });
    }
    return out;
};
const object = (text, cx) => {
    const r = Yaml.parse(text);
    if (Result.isFailure(r) || !Predicate.isObject(r.success)) {
        cx.fail(`${String.slice(text, 0, 40)} is no object`);
        return undefined;
    }
    return r.success;
};
const ID = /^[\p{L}\p{N}_.][\p{L}\p{N}_.-]*$/u;
const participant = (s, name, cx) => {
    if (name === "") {
        cx.fail("a participant has no name");
        return undefined;
    }
    const known = s.participants[s.index.get(name) ?? -1];
    if (known !== undefined)
        return known;
    const id = ID.test(name) ? name : String.replace(String.replace(name, /[^\p{L}\p{N}_.-]+/gu, "_"), /^-+/, "") || "_";
    const p = id === name ? { id } : { id, label: name };
    const idx = s.participants.push(p) - 1;
    s.index.set(name, idx);
    cx.track("participants", idx);
    return p;
};
/** A participant declared in a box stands in it; one in a box already is refused another. */
const intoBox = (p, cx) => {
    // The outermost box open: a box inside a box is in it.
    const box = Option.getOrUndefined(Array.findFirst(cx.blocks, (b) => Option.fromUndefinedOr(b.scope.box)));
    if (box === undefined)
        return;
    if (p.box !== undefined && p.box !== box) {
        const message = `${p.id} is in a box already and can't be in another; declare each participant inside one box only`;
        cx.report(Problem.make("sequence/participant-in-two-boxes", "", message, { severity: "error" }));
    }
    else
        p.box = box;
};
const declare = (s, v, cx) => {
    const parts = /^(.+?)\s*(@\{[\s\S]*\})?(?:\s+as\s+([\s\S]+))?$/i.exec(globalThis.String(v["rest"]));
    const p = participant(s, String.trim(parts?.[1] ?? ""), cx);
    if (p === undefined)
        return undefined;
    const config = parts?.[2] === undefined ? {} : object(String.slice(parts[2], 1), cx);
    if (config === undefined)
        return undefined;
    const kind = Option.getOrElse(Array.findFirst(kinds, (k) => k === config["type"]), () => (v["kw"] === "actor" ? "actor" : "participant"));
    if (kind !== "participant")
        p.kind = kind;
    for (const k of Record.keys(config))
        if (k !== "type" && k !== "alias")
            R.lossy(cx, `${k} on ${p.id} is not kept`);
    const named = parts?.[3] ?? config["alias"];
    const alias = typeof named === "string" ? words(named) : undefined;
    if (alias !== undefined && alias.text !== p.id)
        p.label = alias.text;
    if (alias?.wrap !== undefined)
        p.wrap = alias.wrap;
    intoBox(p, cx);
    return p;
};
const DECLARE = { kw: { _tag: "Word", of: ["participant", "actor"] } };
const participantLine = { pattern: "{kw} {rest:Rest}", slots: DECLARE, read: (s, v, cx) => void declare(s, v, cx) };
const createLine = {
    pattern: "create {kw} {rest:Rest}",
    slots: DECLARE,
    read: (s, v, cx) => {
        const p = declare(s, v, cx);
        if (p)
            s.create = p.id;
    }
};
const destroyLine = {
    pattern: "destroy {who:Rest}",
    read: (s, v, cx) => {
        const p = participant(s, globalThis.String(v["who"]), cx);
        if (p)
            s.destroy.push(p.id);
    }
};
const boxLine = {
    pattern: "{kw}{rest:Rest}",
    slots: { kw: { _tag: "Word", of: ["box"] } },
    read: (s, v, cx) => {
        const rest = String.trim(globalThis.String(v["rest"] ?? ""));
        const first = /^(?:(?:rgba?|hsla?)\([^)]*\)|#[0-9a-f]{3,8}\b|[a-z]+)/i.exec(rest)?.[0] ?? "";
        const lower = String.toLowerCase(first);
        const color = /[(#]/.test(first) || lower === "transparent" || Color.names().includes(lower) ? first : undefined;
        const label = words(String.slice(rest, color?.length ?? 0));
        const id = `box${s.boxes.length + 1}`;
        const idx = s.boxes.push({
            id,
            ...(label.text === "" ? {} : { label: label.text }),
            ...(color === undefined ? {} : { color }),
            ...(label.wrap === undefined ? {} : { wrap: label.wrap })
        }) - 1;
        cx.track("boxes", idx);
        cx.scope.box = id;
    }
};
/** A link, written label @ url: the label is all before the last @. */
const linkOf = (text, cx) => Option.match(String.lastIndexOf(text, "@"), {
    onNone: () => {
        cx.fail("a link is written label @ url");
        return undefined;
    },
    onSome: (at) => ({ [String.trim(String.slice(text, 0, at))]: String.trim(String.slice(text, at + 1)) })
});
/** Links or properties written as an object: each value as text. */
const propertiesOf = (text, cx) => {
    const obj = object(text, cx);
    return obj === undefined
        ? undefined
        : Record.fromEntries(Array.map(Record.toEntries(obj), ([k, x]) => [k, globalThis.String(x)]));
};
const menuLine = {
    pattern: "{kw} {who:Rest}: {text:Rest}",
    slots: { kw: { _tag: "Word", of: ["links", "link", "properties", "details"] } },
    read: (s, v, cx) => {
        const p = participant(s, globalThis.String(v["who"]), cx);
        if (p === undefined)
            return;
        const text = entities(globalThis.String(v["text"]));
        if (v["kw"] === "details")
            return R.lossy(cx, `the details of ${p.id} are Mermaid's own and are not kept`);
        const add = v["kw"] === "link" ? linkOf(text, cx) : propertiesOf(text, cx);
        if (add === undefined)
            return;
        if (v["kw"] === "properties")
            p.properties = { ...p.properties, ...add };
        else
            p.links = { ...p.links, ...add };
    }
};
/** The innermost step a line is in, past its own block when it opens one (`own`). */
const within = (cx, own = false) => cx.enclosing("step", own ? 1 : 0);
const push = (s, cx, step, own = false) => {
    const parent = within(cx, own);
    cx.track("steps", s.steps.push(parent === undefined ? step : { ...step, in: parent }) - 1);
};
/** Which ends of a message meet a central ring: `()` before the arrow at the sender, after it at the receiver. */
const connectOf = (central, mark) => central && mark === "()" ? "both" : central ? "sender" : mark === "()" ? "receiver" : undefined;
/** Which of a message's ends the destroy steps before it name: the sender, the receiver, or both. */
const destroyOf = (s, from, to) => {
    const ds = s.destroy.includes(from);
    const dr = s.destroy.includes(to);
    return ds && dr ? "both" : ds ? "sender" : dr ? "receiver" : undefined;
};
/** Each arrow by its token, as the message pattern's `arrow` slot reads it. */
const ARROW_OF = /*#__PURE__*/ new Map(ARROWS);
const message = {
    pattern: "{from:Rest}{central}{arrow}{mark}{to:Rest}: {text:Rest}",
    slots: {
        central: { _tag: "Word", of: ["()", ""] },
        arrow: { _tag: "Word", of: /*#__PURE__*/ Array.map(ARROWS, ([t]) => t) },
        mark: { _tag: "Word", of: ["()", "+", "-", ""] }
    },
    read: (s, v, cx) => {
        const a = participant(s, globalThis.String(v["from"]), cx);
        const b = a === undefined ? undefined : participant(s, globalThis.String(v["to"]), cx);
        if (a === undefined || b === undefined)
            return;
        const from = a.id;
        const to = b.id;
        const { text, wrap } = words(globalThis.String(v["text"]));
        const mark = v["mark"];
        const created = s.create;
        const connect = connectOf(v["central"] === "()", mark);
        if (created !== undefined && created !== to)
            return cx.fail(`${created} is created, so a message must go to it`);
        if (Array.some(s.destroy, (x) => x !== from && x !== to)) {
            return cx.fail(`${Array.join(s.destroy, ", ")} is destroyed, so a message must come from or go to it`);
        }
        const destroy = destroyOf(s, from, to);
        const arrow = ARROW_OF.get(Grammar.text(v, "arrow"));
        s.create = undefined;
        s.destroy.length = 0;
        push(s, cx, {
            type: "message",
            from,
            to,
            ...(text === "" ? {} : { text }),
            ...arrow,
            ...(mark === "+" ? { activate: true } : mark === "-" ? { deactivate: true } : {}),
            ...(connect && { connect }),
            ...(created === undefined ? {} : { create: true }),
            ...(destroy && { destroy }),
            ...(wrap === undefined ? {} : { wrap })
        });
    }
};
const noteLine = {
    pattern: "Note {side} {who:Rest}: {text:Rest}",
    slots: { side: { _tag: "Word", of: ["left of", "right of", "over"] } },
    read: (s, v, cx) => {
        const who = Array.map(String.split(globalThis.String(v["who"]), ","), (w) => String.trim(w));
        if (who.length > 2)
            return cx.fail("a note is over one or two participants");
        const ids = [];
        for (const w of who) {
            const p = participant(s, w, cx);
            if (p === undefined)
                return;
            ids.push(p.id);
        }
        const { text, wrap } = words(globalThis.String(v["text"]));
        const side = v["side"] === "over" ? "over" : v["side"] === "left of" ? "left" : "right";
        push(s, cx, {
            type: "note",
            side,
            at: ids[0] ?? "",
            text,
            ...(ids[1] === undefined ? {} : { and: ids[1] }),
            ...(wrap === undefined ? {} : { wrap })
        });
    }
};
const activation = {
    pattern: "{kw} {who:Rest}",
    slots: { kw: { _tag: "Word", of: ["activate", "deactivate"] } },
    read: (s, v, cx) => {
        const p = participant(s, globalThis.String(v["who"]), cx);
        if (p !== undefined)
            push(s, cx, { type: v["kw"] === "activate" ? "activate" : "deactivate", participant: p.id });
    }
};
const autonumber = {
    pattern: "{kw}{rest:Rest}",
    slots: { kw: { _tag: "Word", of: ["autonumber"] } },
    read: (s, v, cx) => {
        const rest = String.trim(globalThis.String(v["rest"] ?? ""));
        if (/^off$/i.test(rest))
            return push(s, cx, { type: "autonumber", off: true });
        const [start, step, ...more] = rest === "" ? [] : Array.map(String.split(rest, /\s+/), Number);
        if (more.length > 0 || !Array.every([start ?? 0, step ?? 0], Number.isFinite)) {
            return cx.fail(`autonumber takes a start and a step: ${rest}`);
        }
        push(s, cx, {
            type: "autonumber",
            ...(start === undefined ? {} : { start }),
            ...(step === undefined ? {} : { step })
        });
    }
};
const blockLine = {
    pattern: "{kind}{label:Rest}",
    slots: { kind: { _tag: "Word", of: ["loop", "alt", "opt", "par", "par_over", "critical", "break", "rect"] } },
    read: (s, v, cx) => {
        const kind = v["kind"] === "par_over" ? "par" : v["kind"];
        const type = Option.getOrElse(Array.findFirst(blockKinds, (k) => k === kind), () => "rect");
        const n = (s.count.get(type) ?? 0) + 1;
        const id = `${type}${n}`;
        s.count.set(type, n);
        cx.scope.step = id;
        const label = String.trim(globalThis.String(v["label"] ?? ""));
        const text = label === "" ? {} : type === "rect" ? { color: label } : { label: words(label).text };
        push(s, cx, { type, id, ...text, ...(v["kind"] === "par_over" ? { over: true } : {}) }, true);
    }
};
const branchLine = {
    pattern: "{kind}{label:Rest}",
    slots: { kind: { _tag: "Word", of: ["else", "and", "option"] } },
    read: (s, v, cx) => {
        const label = words(globalThis.String(v["label"] ?? "")).text;
        const type = v["kind"] === "else" ? "else" : v["kind"] === "and" ? "and" : "option";
        cx.track("steps", s.steps.push({ type, in: within(cx) ?? "", ...(label === "" ? {} : { label }) }) - 1);
    }
};
const finish = (s, cx) => {
    const syntax = (message) => cx.report(Problem.make("syntax", "", message));
    if (s.create !== undefined)
        syntax(`${s.create} is created, and no message goes to it after`);
    if (s.destroy.length > 0) {
        syntax(`${Array.join(s.destroy, ", ")} is destroyed, and no message comes from or goes to it after`);
    }
    return {
        ...R.plainFront(s),
        participants: s.participants,
        ...(s.boxes.length === 0 ? {} : { boxes: s.boxes }),
        steps: s.steps
    };
};
const FLAGS = {
    mirrorActors: "mirror",
    showSequenceNumbers: "numbered",
    hideUnusedParticipants: "hideUnused"
};
const readFront = (m, path, value) => {
    const key = path === "config.wrap"
        ? "wrap"
        : String.startsWith(path, "config.sequence.")
            ? String.slice(path, 16)
            : "";
    const flag = FLAGS[key];
    if (typeof value === "boolean" && !value && (flag !== undefined || key === "rightAngles" || key === "wrap"))
        return m;
    if (value === true && flag !== undefined) {
        const options = { ...m.options };
        options[flag] = true;
        return { ...m, options };
    }
    const layout = m.layout ?? {};
    if (key === "rightAngles" && value === true)
        return { ...m, layout: { ...layout, routes: "orthogonal" } };
    if (key === "messageAlign" && (value === "left" || value === "center" || value === "right")) {
        return { ...m, options: { ...m.options, align: value } };
    }
    if (key !== "wrap" || value !== true)
        return undefined;
    const wrap = (s) => ((s.type === "message" || s.type === "note") && s.wrap === undefined ? { ...s, wrap: true } : s);
    return { ...m, steps: Array.map(m.steps, wrap) };
};
/** The sequence grammar. Writing reports what Mermaid cannot hold (`lossy`). */
export const grammar = /*#__PURE__*/ (() => Grammar.make({
    keyword: "sequenceDiagram",
    init,
    ignoreCase: true,
    lines,
    header: R.header("sequenceDiagram"),
    patterns: [
        ...R.titles((t) => words(t).text, entities),
        createLine,
        participantLine,
        destroyLine,
        activation,
        autonumber,
        noteLine,
        menuLine,
        message
    ],
    blocks: [{ open: boxLine, close: "end" }, { open: blockLine, close: "end", dividers: [branchLine] }],
    finish,
    readFront,
    writeFront,
    write
}))();
/** `sequenceDiagram` text in and out. */
export const mermaid = /*#__PURE__*/ Mermaid.make(Sequence, grammar);
