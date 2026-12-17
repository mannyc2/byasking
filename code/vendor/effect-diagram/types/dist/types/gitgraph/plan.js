/**
 * GitGraph's graph, plain: lanes in Mermaid's order, where each branch starts, each commit's parents, and the
 * refusals Mermaid makes (a merge with nothing to take in, a cherry-pick of a commit on its own branch or not made
 * yet, a branch starting from a commit made after its own first), and a commit id used twice (`duplicate-id`, a
 * warning: Mermaid keeps only the later commit).
 *
 * @since 1.0.0
 */
import * as Part from "@effect-diagram/doc/Part";
import * as Problem from "@effect-diagram/doc/Problem";
import * as Array from "effect/Array";
import { memoize } from "effect/Function";
import * as Number from "effect/Number";
export const plan = /*#__PURE__*/ memoize((m) => {
    const keys = Part.keysOf(m.commits, { key: "commits", id: "id" });
    const byId = new Map(Array.map(m.branches, (b) => [b.id, b]));
    const ids = Array.dedupe([...Array.map(m.branches, (b) => b.id), ...Array.map(m.commits, (c) => c.branch)]);
    const rank = (id, i) => byId.get(id)?.order ?? i / (ids.length + 1);
    const lanes = Array.map(Array.map(ids, (id, i) => [id, rank(id, i)]).sort((a, b) => a[1] - b[1]), ([id]) => id);
    const history = new Map(Array.map(ids, (id) => [id, []]));
    Array.forEach(m.commits, (c, i) => history.get(c.branch)?.push(i));
    const problems = [];
    const drop = (at, message) => problems.push(Problem.removable("gitGraph/refused", at, message));
    const at = new Map();
    for (const b of m.branches) {
        if (b.from === undefined)
            continue;
        const own = history.get(b.id)?.[0] ?? Infinity;
        const from = history.get(b.from) ?? [];
        const n = b.at ?? Array.countBy(from, Number.isLessThan(own));
        at.set(b.id, n);
        if (n !== 0 && !((from[n - 1] ?? Infinity) < own)) {
            drop(Part.pointer(["branches", b.id, "at"]), `branch ${b.id} starts after commit ${n} of ${b.from}, made after its own`);
        }
    }
    const startOf = (id, seen) => {
        const b = byId.get(id);
        const n = at.get(id);
        if (b?.from === undefined || n === undefined || seen.has(id))
            return -1;
        seen.add(id);
        return n === 0 ? startOf(b.from, seen) : history.get(b.from)?.[n - 1] ?? -1;
    };
    const tip = new Map();
    const head = (id) => tip.get(id) ?? startOf(id, new Set());
    const parents = [];
    const named = new Map();
    // A merge's other parent, the merged branch's head; -1 for none, and for a merge with nothing to take in (refused).
    const mergeOf = (c, i, own, path) => {
        if (c.merge === undefined)
            return -1;
        const other = head(c.merge);
        if (c.merge !== c.branch && own >= 0 && other >= 0 && other !== own)
            return other;
        drop(`${path}/merge`, `commit ${keys[i]} merges ${c.merge} into ${c.branch}: there is nothing to merge`);
        return -1;
    };
    // The commit a cherry-pick takes, an earlier one on another branch; -1 for none, and for one refused. A parent is
    // named for a merge's pick, and only for one: one named otherwise, or no parent of the pick, is refused.
    const pickOf = (c, i, own, path) => {
        const j = c.pick === undefined ? -1 : keys.indexOf(c.pick);
        const picks = j >= 0 && j < i && m.commits[j]?.branch !== c.branch && own >= 0;
        if (c.pick !== undefined && !picks) {
            drop(`${path}/pick`, `commit ${keys[i]} picks ${c.pick}, which is no earlier commit on another branch`);
        }
        else if (picks && (m.commits[j]?.merge !== undefined) !== (c.parent !== undefined)) {
            const message = `commit ${keys[i]} picks ${c.pick}: a parent is named for a merge, and only for one`;
            if (c.parent === undefined)
                problems.push(Problem.make(`gitGraph/refused`, path, message));
            else
                drop(`${path}/parent`, message);
        }
        else if (c.parent !== undefined && !(picks && parents[j]?.includes(keys.indexOf(c.parent)))) {
            drop(`${path}/parent`, `commit ${keys[i]} takes ${c.parent}, no parent of a commit it picks`);
        }
        return picks ? j : -1;
    };
    // Mermaid's id is the label where there is one: Mermaid keeps only the later commit of an id, unsaid.
    const sameId = (c, i, path) => {
        const said = c.label ?? c.id;
        if (said === undefined)
            return;
        const first = named.get(said);
        if (first === undefined) {
            named.set(said, keys[i] ?? String(i));
            return;
        }
        const message = `commit ${keys[i]} has the id ${said}, as commit ${first} does: Mermaid keeps only the later`;
        const fix = c.label === undefined ? {} : { fix: [{ op: "remove", path: `${path}/label` }] };
        problems.push(Problem.make("gitGraph/same-id", path, message, fix));
    };
    Array.forEach(m.commits, (c, i) => {
        const own = head(c.branch);
        const path = Part.pointer(["commits", keys[i] ?? String(i)]);
        const ps = own >= 0 ? [own] : [];
        const other = mergeOf(c, i, own, path);
        if (other >= 0)
            ps.push(other);
        const j = pickOf(c, i, own, path);
        if (j >= 0)
            ps.push(j);
        parents.push(ps);
        tip.set(c.branch, i);
        sameId(c, i, path);
    });
    const tips = new Map(Array.map(lanes, (id) => [id, head(id)]));
    return { keys, lanes, parents, at, tips, problems };
});
/** The plan's problems: what Mermaid refuses to draw. */
export const lint = (model) => plan(model).problems;
