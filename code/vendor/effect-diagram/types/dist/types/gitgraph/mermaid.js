/**
 * Mermaid `gitGraph` as a Grammar table: header (`gitGraph TB:`), `commit`, `branch`, `checkout`/`switch`, `merge`,
 * `cherry-pick`, and `config.gitGraph` front matter.
 *
 * @since 1.0.0
 */
import * as R from "@effect-diagram/core/kit/Mermaid";
import * as Mermaid from "@effect-diagram/core/Mermaid";
import * as Problem from "@effect-diagram/doc/Problem";
import * as Grammar from "@effect-diagram/grammar/Grammar";
import * as Array from "effect/Array";
import * as Option from "effect/Option";
import * as Predicate from "effect/Predicate";
import * as String from "effect/String";
import { GitGraph as Type } from "./index.js";
import { plan } from "./plan.js";
const init = ({ front }) => {
    const name = Array.reduce(["config", "gitGraph", "mainBranchName"], front, (o, k) => (Predicate.isObject(o) ? o[k] : undefined));
    const main = typeof name === "string" && String.hasNonWhitespace(name) ? name : "main";
    return {
        ...R.titled(),
        direction: R.opt(),
        current: "main",
        branchesList: R.arr({ id: "main" }),
        commitsList: R.arr(),
        branches: new Map([[main, "main"]]),
        commits: new Map(),
        headed: new Set()
    };
};
const ID = /^[\p{L}\p{N}_.][\p{L}\p{N}_.-]*$/u;
const KEYWORDS = /^(commit|branch|checkout|switch|merge|cherry-pick|gitGraph|title|acc\w+|NORMAL|REVERSE|HIGHLIGHT)$/;
const KINDS = { NORMAL: null, REVERSE: "reverse", HIGHLIGHT: "highlight" };
const TOKEN = /\s*(?:(\w+)\s*:\s*)?("[^"]*"|[^\s":]+)/y;
const slug = (t) => (ID.test(t) ? t : R.dashSlug(t, "x"));
const fresh = (text, taken) => {
    const base = slug(text);
    let id = base;
    for (let n = 2; Array.some(taken, (e) => e.id === id); n++)
        id = `${base}-${n}`;
    return id;
};
const tokens = (rest, cx) => {
    const out = [];
    TOKEN.lastIndex = 0;
    let end = 0;
    for (let t = TOKEN.exec(rest); t !== null; t = TOKEN.exec(rest)) {
        const raw = t[2] ?? "";
        out.push([t[1] ?? "", R.unquote(raw, { escapes: false }), String.startsWith(raw, "\"")]);
        end = TOKEN.lastIndex;
    }
    const left = String.trim(String.slice(rest, end));
    if (left !== "") {
        cx.fail(`cannot read "${left}"`);
        return undefined;
    }
    return out;
};
const branchLine = (s, words, cx) => {
    const [first, ...rest] = words;
    const name = first?.[1] ?? "";
    if (s.branches.has(name))
        return cx.fail(`branch ${name} exists already; check it out to go back to it`);
    const b = { id: fresh(name, s.branchesList) };
    if (b.id !== name)
        b.name = name;
    for (const [k, value] of rest) {
        if (k !== "order" || !/^\d+$/.test(value))
            return cx.fail(`branch takes order: and a whole number, not ${k}`);
        b.order = Number(value);
    }
    if (s.headed.has(s.current)) {
        s.headed.add(b.id);
        Object.assign(b, { from: s.current, at: Array.filter(s.commitsList, (c) => c.branch === s.current).length });
    }
    s.branches.set(name, b.id);
    s.current = b.id;
    cx.track("branches", s.branchesList.push(b) - 1);
};
/** The commit a cherry-pick names, by the id it was written with. */
const refOf = (s, t) => s.commits.get(t) ?? slug(t);
/**
 * Takes one word of a commit, merge or cherry-pick into the commit or `got`; false for a word it does not take. Its
 * arguments are plain, not tuples: it runs for every word read.
 */
const take = (s, kw, c, got, word) => {
    const [k, value, quoted] = word;
    if (kw === "merge" && k === "" && c.merge === undefined)
        c.merge = s.branches.get(value) ?? slug(value);
    else if (k === "tag")
        got.tags.push(value);
    else if (k === "id" && kw === "cherry-pick")
        c.pick = refOf(s, value);
    else if (k === "id")
        got.text = value;
    else if (k === "parent" && kw === "cherry-pick")
        c.parent = refOf(s, value);
    else if (k === "type" && kw !== "cherry-pick" && KINDS[value] !== undefined)
        got.kind = KINDS[value] ?? undefined;
    else if (kw === "commit" && (k === "msg" || (k === "" && quoted)))
        c.message = value;
    else
        return false;
    return true;
};
const commitLine = (s, kw, words, cx) => {
    const c = { branch: s.current };
    const got = { tags: [], text: undefined, kind: undefined };
    for (const word of words) {
        const [k, value] = word;
        if (!take(s, kw, c, got, word))
            return cx.fail(`${kw} takes no ${k === "" ? value : `${k}: ${value}`}`);
    }
    const { kind, tags, text } = got;
    if (kind !== undefined)
        c.kind = kind;
    if (tags.length > 0)
        c.tags = tags;
    if (text !== undefined) {
        c.id = fresh(text, s.commitsList);
        if (c.id !== text)
            c.label = text;
        s.commits.set(text, c.id);
    }
    s.headed.add(s.current);
    cx.track("commits", s.commitsList.push(c) - 1);
};
const finish = (s) => ({
    ...R.plainFront(s),
    ...(s.direction ? { layout: { direction: s.direction } } : {}),
    branches: Array.map(s.branchesList, (b) => {
        // The commits on the branch it starts from before its own first, or all of them.
        const own = Array.findFirstIndex(s.commitsList, (c) => c.branch === b.id);
        const upTo = Option.getOrElse(own, () => s.commitsList.length);
        const n = Array.countBy(s.commitsList, (c, i) => c.branch === b.from && i < upTo);
        if (b.at !== n)
            return b;
        const { at: _, ...rest } = b;
        return rest;
    }),
    commits: s.commitsList
});
const write = (m, w, report) => {
    const p = plan(m);
    const lossy = (msg) => R.lossy({ report }, msg);
    const q = (t) => {
        if (String.includes(t, "\""))
            lossy(`Mermaid holds no " in ${t}; ' stands in`);
        return `"${String.replace(String.replace(t, /"/g, "'"), /\s*\n\s*/g, " ")}"`;
    };
    const byId = new Map(Array.map(m.branches, (b) => [b.id, b]));
    const nameOf = (id) => {
        const n = byId.get(id)?.name ?? id;
        return /^\w([-./\w]*[-\w])?$/.test(n) && !KEYWORDS.test(n) ? n : q(n);
    };
    const textOf = (id) => q(Option.match(Array.findFirst(m.commits, (c) => c.id === id), { onNone: () => id, onSome: (c) => c.label ?? id }));
    const main = m.branches[0]?.id ?? "main";
    const made = new Set([main]);
    const count = new Map();
    let current = main;
    const go = (id) => {
        if (id !== current)
            w.line(`checkout ${nameOf(id)}`);
        current = id;
    };
    const make = (b, from) => {
        if (slug(b.name ?? b.id) !== b.id)
            lossy(`branch ${b.id} reads back as ${slug(b.name ?? b.id)}, from its name`);
        made.add(b.id);
        go(from);
        w.line(`branch ${nameOf(b.id)}${b.order === undefined ? "" : ` order: ${b.order}`}`);
        current = b.id;
        after(b.id, 0);
    };
    const after = (from, n) => {
        for (const b of m.branches) {
            if (!made.has(b.id) && b.from === from && (from === undefined || p.at.get(b.id) === n))
                make(b, from ?? main);
        }
    };
    // A commit, merge or cherry-pick, and what Mermaid holds none of reported.
    const commit = (c) => {
        if (c.label !== undefined && slug(c.label) !== c.id) {
            lossy(`commit ${c.id ?? c.label} reads back as ${slug(c.label)}`);
        }
        const id = c.label ?? c.id;
        const tags = Array.join(Array.map(c.tags ?? [], (t) => ` tag: ${q(t)}`), "");
        const own = id === undefined ? "" : ` id: ${q(id)}`;
        const kind = c.kind === undefined ? "" : ` type: ${String.toUpperCase(c.kind)}`;
        if (c.merge !== undefined)
            w.line(`merge ${nameOf(c.merge)}${own}${tags}${kind}`);
        else if (c.pick !== undefined) {
            w.line(`cherry-pick id: ${textOf(c.pick)}${c.parent === undefined ? "" : ` parent: ${textOf(c.parent)}`}${tags}`);
        }
        else
            w.line(`commit${own}${c.message === undefined ? "" : ` msg: ${q(c.message)}`}${kind}${tags}`);
        if ((c.merge ?? c.pick) !== undefined && (c.message !== undefined || (c.pick !== undefined && own + kind !== ""))) {
            lossy(`Mermaid's ${c.merge === undefined ? "cherry-pick" : "merge"} holds no message, and a cherry-pick no id or type`);
        }
    };
    const d = m.layout?.direction;
    w.block(`gitGraph${d === "TB" || d === "BT" || d === "LR" ? ` ${d}:` : ""}`, () => {
        after(undefined, 0);
        after(main, 0);
        for (const c of m.commits) {
            if (!made.has(c.branch)) {
                lossy(`branch ${c.branch} is made where its first commit is`);
                make(byId.get(c.branch) ?? { id: c.branch }, current);
            }
            go(c.branch);
            commit(c);
            count.set(c.branch, (count.get(c.branch) ?? 0) + 1);
            after(c.branch, count.get(c.branch) ?? 0);
        }
        for (const b of m.branches) {
            if (made.has(b.id))
                continue;
            lossy(`branch ${b.id} is made after the last commit: what it starts from comes later`);
            make(b, current);
        }
    });
};
const rename = (m, name) => {
    const old = m.branches[0]?.id;
    const id = slug(name);
    const to = (x) => (x === old ? id : x);
    return {
        ...m,
        branches: Array.map(m.branches, (b, i) => {
            const own = i > 0 ? b : { ...b, id, ...(id === name ? {} : { name }) };
            return b.from === undefined ? own : { ...own, from: to(b.from) };
        }),
        commits: Array.map(m.commits, (c) => ({
            ...c,
            branch: to(c.branch),
            ...(c.merge === undefined ? {} : { merge: to(c.merge) })
        }))
    };
};
export const grammar = /*#__PURE__*/ (() => Grammar.make({
    keyword: "gitGraph",
    init,
    header: {
        pattern: "gitGraph{rest:Rest}",
        read: (s, v, cx) => {
            const d = /^\s*(LR|TB|BT)?\s*:?\s*$/.exec(globalThis.String(v["rest"] ?? ""));
            if (!d) {
                return cx.fail(`gitGraph takes LR, TB or BT and a colon, not ${String.trim(globalThis.String(v["rest"]))}`);
            }
            if (d[1] === "LR" || d[1] === "TB" || d[1] === "BT")
                s.direction = d[1];
        }
    },
    patterns: [
        ...R.titles(),
        {
            pattern: "{kw}{rest:Rest}",
            slots: { kw: { _tag: "Word", of: ["commit", "branch", "checkout", "switch", "merge", "cherry-pick"] } },
            read: (s, v, cx) => {
                const kw = globalThis.String(v["kw"]);
                const words = tokens(globalThis.String(v["rest"] ?? ""), cx);
                if (!words)
                    return;
                if (kw === "branch")
                    return branchLine(s, words, cx);
                if (kw !== "checkout" && kw !== "switch")
                    return commitLine(s, kw, words, cx);
                const [first, ...more] = words;
                const k = first?.[0] ?? "";
                const name = first?.[1] ?? "";
                if (k !== "" || more.length > 0 || name === "")
                    return cx.fail(`${kw} takes one branch name`);
                s.current = s.branches.get(name) ?? fresh(name, s.branchesList);
                if (!s.branches.has(name)) {
                    const message = `${kw} ${name} names no branch made before it, nor the main branch: Mermaid refuses it`;
                    cx.report(Problem.make("gitGraph/refused", "", message));
                }
            }
        }
    ],
    finish,
    front: {
        section: "gitGraph",
        fields: {
            showBranches: R.bool("showBranches"),
            showCommitLabel: R.bool("showCommitLabel"),
            parallelCommits: R.bool("parallelCommits"),
            rotateCommitLabel: { read: (m, v) => (v === false ? m : undefined) },
            mainBranchName: {
                read: (m, v) => (typeof v === "string" && String.hasNonWhitespace(v) ? rename(m, v) : undefined),
                write: (m) => {
                    const main = m.branches[0];
                    const n = main?.name ?? main?.id;
                    return n && n !== "main" ? n : undefined;
                }
            },
            mainBranchOrder: {
                read: (m, v) => {
                    const [main, ...rest] = m.branches;
                    return typeof v === "number" && main ? { ...m, branches: [{ ...main, order: v }, ...rest] } : undefined;
                },
                write: (m) => m.branches[0]?.order
            }
        },
        write: (m) => R.orderFront(m, ["LR", "TB", "BT"])
    },
    write
}))();
export const mermaid = /*#__PURE__*/ Mermaid.make(Type, grammar);
