import * as Part from "@effect-diagram/doc/Part";
import * as Patch from "@effect-diagram/doc/Patch";
import * as Array from "effect/Array";
import * as Option from "effect/Option";
import * as Result from "effect/Result";
import { applyPlain, encoded, modelPositions } from "./positions.js";
const MEMBERSHIP = "#";
const NAMED = "@";
const isPosition = (token) => token === "-" || /^\d+$/.test(token);
/** Whether two tokens at one depth meet: equal, or a membership against a position or a membership. */
const meets = (a, b) => a === b || (a === MEMBERSHIP && (isPosition(b) || b === MEMBERSHIP)) || (b === MEMBERSHIP && isPosition(a));
/** Whether two pointers overlap: token by token they meet as far as the shorter goes (one is the other's head). */
export const overlaps = (p, q) => {
    const n = Math.min(p.length, q.length);
    for (let i = 0; i < n; i++) {
        const [a, b] = [p[i], q[i]];
        if (a === undefined || b === undefined || !meets(a, b))
            return false;
    }
    return true;
};
const anyOverlap = (as, bs) => Array.some(as, (a) => Array.some(bs, (b) => overlaps(a, b)));
/** Whether what the changes write touches what a choice writes or reads. */
const touches = (written, choice) => anyOverlap(written, choice.writes) || anyOverlap(written, choice.reads);
/** Spec 04 §3.2's rule: the board's. */
export const decide = (seen) => {
    if (seen.deleted)
        return { _tag: "Abort", reason: "deleted" };
    if (Option.exists(seen.shown, (shown) => touches(seen.written, shown)))
        return { _tag: "Abort", reason: "conflict" };
    if (anyOverlap(seen.written, seen.support))
        return { _tag: "Regenerate" };
    const keep = Array.filterMap(seen.choices, (c, i) => (touches(seen.written, c) ? Result.failVoid : Result.succeed(i)));
    return { _tag: "Rebase", keep };
};
/** A pointer's tokens, a trailing `-` as the length of the array it appends to in `doc`. */
const tokensIn = (doc, path) => {
    const tokens = Option.getOrElse(Part.tokens(path), () => []);
    const last = tokens.length - 1;
    const parent = Part.valueAt(doc, tokens.slice(0, -1));
    if (tokens[last] === "-" && Array.isArray(parent))
        tokens[last] = String(parent.length);
    return tokens;
};
/** Whether a member is known by its place alone: it has no id and no ends. */
const byPlace = (key) => /^#\d+$/.test(key);
/** One operation's pointers as it found `before` and left `after`, each member named by its key. */
const pointersOf = (colls, before, after, op) => {
    const tokens = tokensIn(before, op.path);
    const joins = op.op !== "replace" && Array.isArray(Part.valueAt(before, tokens.slice(0, -1)));
    const [head = "", slot, ...rest] = tokens;
    const coll = Array.findFirst(colls, (c) => c.key === head);
    const at = Option.isSome(coll) && slot !== undefined
        ? [head, NAMED + named(coll.value, before, after, op, slot, rest.length === 0), ...rest]
        : tokens;
    const own = joins ? [at, [...at.slice(0, -1), MEMBERSHIP]] : [at];
    if (Option.isNone(coll) || slot === undefined)
        return own;
    const [was, now] = [
        Part.keysOf(Part.elementsOf(before, head), coll.value),
        Part.keysOf(Part.elementsOf(after, head), coll.value)
    ];
    const came = [...Array.difference(was, now), ...Array.difference(now, was)];
    if (came.length === 0)
        return own;
    if (Array.some([...was, ...now], byPlace))
        return [[head]];
    return [...own, [head, MEMBERSHIP], ...Array.map(came, (key) => [head, NAMED + key])];
};
/** The key of the member an operation's slot names: an added member's after it, any other's before. */
const named = (coll, before, after, op, slot, whole) => {
    if (!/^\d+$/.test(slot))
        return slot;
    const doc = op.op === "add" && whole ? after : before;
    return Part.keysOf(Part.elementsOf(doc, coll.key), coll)[Number(slot)] ?? slot;
};
/** The pointers a patch of positions writes, each member named by its key, walked operation by operation from `doc`. */
const walk = (colls, doc, patch) => {
    let at = doc;
    return Array.flatMap(patch, (op) => {
        const before = at;
        const next = applyPlain(before, [op]);
        if (Result.isSuccess(next))
            at = next.success;
        return pointersOf(colls, before, at, op);
    });
};
/** A change made on `before` as the board records it once it lands (`Landed`): its operations as positions. */
export const edited = (diagram, before, patch) => ({
    ops: modelPositions(diagram, before, patch)
});
/** What the decision sees: the changes landed and what the drag held, named by ids against the drag's model. */
export const seen = (landing, held) => {
    const { diagram, origin } = landing;
    const colls = diagram.collections;
    const doc = encoded(diagram, origin);
    const ref = Part.fromKey(landing.part);
    const member = Option.filter(ref, (r) => Array.some(colls, (c) => c.key === r.collection));
    const part = Option.match(ref, {
        onNone: () => [],
        onSome: (r) => [r.collection, Option.isSome(member) ? NAMED + r.id : r.id]
    });
    const siblings = Option.toArray(Option.map(member, (r) => [r.collection, MEMBERSHIP]));
    const footprint = (choice) => ({
        writes: walk(colls, doc, Result.getOrElse(Patch.resolve(diagram)(origin, choice.patch), () => choice.patch)),
        reads: choice.gesture === "order" ? [part, ...siblings] : [part]
    });
    const after = encoded(diagram, landing.after);
    return {
        written: walk(colls, doc, Array.flatMap(landing.edits, (e) => e.ops)),
        deleted: Option.exists(member, (r) => Part.indexOf(colls, doc, r.collection, r.id) >= 0 && Part.indexOf(colls, after, r.collection, r.id) < 0),
        shown: Option.map(held.shown, footprint),
        support: [...Array.map(colls, (c) => [c.key, MEMBERSHIP]), part],
        choices: Array.map(held.choices, footprint)
    };
};
/** The board's `decide` for `Session.rebase`: what the drag held read against the changes landed under it. */
export const decider = (landing, rule = decide) => (held) => rule(seen(landing, held));
