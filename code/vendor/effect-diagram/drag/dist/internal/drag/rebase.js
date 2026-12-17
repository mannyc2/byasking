import * as Array from "effect/Array";
import { decide } from "./match.js";
import { nodeOf, resolve } from "./nodes.js";
import { press } from "./press.js";
import { fromStart } from "./view.js";
/** What the drag holds: the latest preview's choice, and every action the spec lists, leaves first, then varies. */
export const heldOf = (m, latest) => ({
    shown: latest.choice,
    choices: [
        ...Array.map(m.list, (leaf) => fromStart(m, leaf.choice)?.action ?? leaf.choice.action),
        ...Array.map(Array.fromIterable(m.varies.values()), (v) => fromStart(m, v.choice)?.action ?? v.choice.action)
    ]
});
/** A memory for `state` drawn as `scene`, from `root`, the pointer where it was: not matched yet. */
const fresh = (m, state, scene, root, chained) => {
    const next = press({
        model: state,
        scene,
        part: m.part,
        at: m.pointer,
        t: m.t,
        root,
        check: m.check,
        keep: m.keep,
        grab: m.grab,
        offset: m.offset,
        feel: m.feel,
        solver: m.solver,
        kernel: m.kernel,
        before: chained ? m.before : undefined,
        beforeKeys: chained ? m.beforeKeys : [],
        chain: m.chain,
        heldAfter: m.heldAfter,
        decide: false
    });
    next.anchor = m.anchor;
    next.trail = m.trail;
    return next;
};
/** The new memory matched at the pointer at once, as a switch's new start is: a rebase is no tremor sample. */
const matchedHere = (next) => {
    next.matched = true;
    next.shown = decide(next, next.pointer, { commit: true, hold: false });
    return next;
};
/**
 * `Regenerate`: the spec the target gives for the new state at the drag's grab, matched at the pointer; the chain
 * starts again.
 */
export const regenerated = (m, state, scene, spec, keys) => {
    return matchedHere(fresh(m, state, scene, resolve(nodeOf(spec), keys), false));
};
/**
 * `Rebase`: the same spec over the new state, the choices `keep` names (indices into `Held.choices`) kept at their
 * targets as the drag last saw them, faded in as far as they were, to be checked against the new state and drawn
 * again; the rest let go. Each pick a `closest` or `custom` made stands.
 */
export const rebased = (m, state, scene, keep) => {
    const next = fresh(m, state, scene, m.root, true);
    const kept = new Set(keep);
    Array.forEach(m.list, (old, i) => {
        const leaf = next.leaves.get(old.key);
        if (leaf === undefined)
            return;
        if (!kept.has(i))
            return void (leaf.status = { _tag: "Bad" });
        const g = leaf.geom;
        const was = old.geom;
        if (g._tag === "Point" && was._tag === "Point")
            g.eff = was.eff ?? g.eff;
        if (g._tag === "Zone" && was._tag === "Zone") {
            g.effBox = was.effBox ?? g.effBox;
            g.reach = was.reach ?? g.reach;
        }
        leaf.fade = old.fade;
    });
    Array.forEach(Array.fromIterable(m.varies.values()), (old, j) => {
        const v = next.varies.get(old.id);
        if (v === undefined)
            return;
        if (!kept.has(m.list.length + j))
            return void next.varies.delete(old.id);
        v.params = old.params;
        v.offset = old.offset;
        v.miss = old.miss;
        v.drawn = old.drawn;
        v.aim = old.aim;
        v.at = old.at;
        v.choice = old.choice;
        v.slope = [...old.slope];
        v.probed = [...old.probed];
        v.anchor = old.anchor;
        v.wanted = old.params;
    });
    for (const [path, i] of m.winners)
        next.winners.set(path, i);
    return matchedHere(next);
};
