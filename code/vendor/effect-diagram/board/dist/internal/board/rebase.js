import * as Part from "@effect-diagram/doc/Part";
import * as Patch from "@effect-diagram/doc/Patch";
import * as Look from "@effect-diagram/scene/Look";
import * as Array from "effect/Array";
import * as Option from "effect/Option";
import * as Predicate from "effect/Predicate";
import * as Record from "effect/Record";
import * as Result from "effect/Result";
import * as Schema from "effect/Schema";
import { invalid, issue } from "./live.js";
import { applyPlain, encoded } from "./positions.js";
/** The patch that puts a look back: each top-level field as it was (an undo; a pull's look, `EventLog.sync`). */
export const lookBack = (before, after) => Array.flatMap(Array.dedupe([...Record.keys(before), ...Record.keys(after)]), (k) => {
    const path = Part.pointer([k]);
    if (Patch.same(before[k], after[k]))
        return [];
    if (before[k] === undefined)
        return [{ op: "remove", path }];
    return [{ op: after[k] === undefined ? "add" : "replace", path, value: Patch.toJson(before[k]) }];
});
/** The next model or look and its inverse, or the problems that refuse it. */
export const apply = (diagram, s, target, patch) => {
    if (target === "model") {
        const applied = Patch.apply(diagram)(s.model, patch);
        if (Result.isFailure(applied)) {
            const reason = applied.failure.reason;
            return { problems: reason._tag === "TooLarge" ? [] : reason.problems, error: applied.failure };
        }
        const undo = Result.getOrElse(Patch.invert(diagram)(s.model, patch), () => []);
        return { model: applied.success, look: s.look, undo };
    }
    const r = applyPlain(s.look, patch);
    const look = Result.isSuccess(r) && isLook(r.success) ? r.success : undefined;
    if (look === undefined || !Predicate.isObject(look) || !Predicate.isObject(s.look)) {
        const msg = "the look patch does not apply";
        return { problems: [issue(msg)], error: invalid(msg) };
    }
    return { model: s.model, look, undo: lookBack(s.look, look) };
};
const isLook = /*#__PURE__*/ Schema.is(Look.Schema);
const isIndex = (token) => token !== undefined && /^\d+$/.test(token);
/** What a patch on the target is written against: the encoded model and its collections, or the look. */
export const docOf = (diagram, s, target) => target === "look" ? { colls: [], doc: s.look } : { colls: diagram.collections, doc: encoded(diagram, s.model) };
/**
 * A patch made against version `base`, moved past the changes landed since. A path naming a part by its id is kept
 * as written (an id names the part wherever it moved); a position shifts past the adds and removes before it.
 */
export const since = (diagram, s, landed, target, patch, base = s.version) => {
    if (!Number.isInteger(base) || base < 0)
        return { at: "", message: `invalid base version ${base}` };
    if (base === s.version)
        return patch;
    if (base > s.version)
        return { at: "", message: `made against version ${base}, past the board's ${s.version}` };
    const later = Array.filter(landed, (l) => l.version > base);
    if (later.length < s.version - base)
        return { at: "", message: `made against version ${base}, older than kept` };
    const { colls, doc } = docOf(diagram, s, target);
    const byId = ([head = "", token]) => token !== undefined && Array.some(colls, (c) => c.key === head) &&
        (!isIndex(token) || Part.indexOf(colls, doc, head, token) >= 0);
    const theirs = Array.filter(later, (l) => l.target === target);
    const over = Array.flatMap(theirs, (l) => l.ops);
    const options = { fixed: byId };
    const moved = Patch.rebase(patch, over, options);
    if (Option.isSome(moved))
        return moved.value;
    // The operation a change since removed: the shortest head of the patch that no longer rebases ends at it.
    const n = Array.findFirst(Array.range(1, Math.max(1, patch.length)), (k) => Option.isNone(Patch.rebase(Array.take(patch, k), over, options)));
    const at = Option.getOrElse(Option.flatMap(n, (k) => Option.map(Array.get(patch, k - 1), (op) => op.path)), () => "");
    return { at, message: "removed by a change since its version" };
};
