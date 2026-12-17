import * as Array from "effect/Array";
import * as Equal from "effect/Equal";
import * as Number from "effect/Number";
import * as Option from "effect/Option";
import * as Order from "effect/Order";
import * as String from "effect/String";
import * as Between from "./between.js";
import { EMPTY_ACTIVE, grabIn, heldAt, hyp, inBox, inflate, joinedChoice, leafScene, union } from "./memory.js";
import { isState } from "./nodes.js";
import { predict, showNumbers, solveShown } from "./solve.js";
const nothing = (near = Infinity) => ({ gap: Infinity, near, area: Infinity, active: EMPTY_ACTIVE });
const nearOf = (results) => Array.reduce(results, Infinity, (n, r) => Math.min(n, r.near));
/** The leaf a match shows: its own, or a blend's heaviest where that is a leaf. */
export const activeLeaf = (a) => {
    if (a._tag === "Leaf")
        return a.leaf;
    return a._tag === "Blended" && a.heaviest?._tag === "Leaf" ? a.heaviest.leaf : undefined;
};
/** The match's own id: the shown leaf's key, a vary's or a between's own id, never their numbers or weights. */
const ownId = (m, a) => {
    switch (a._tag) {
        case "Vary":
            return m.kernel.varyId(a.vary.id, a.vary.params);
        case "Blended":
            return a.id;
        case "Leaf":
            return a.leaf.same ? undefined : a.leaf.key;
        case "Empty":
            return undefined;
        default:
            return a;
    }
};
/** A match's id (the one shown unless given), after the keys of the starts a switch went through: `""` at the start. */
export const matchIdOf = (m, active = m.shown.active) => {
    const own = ownId(m, active);
    return Array.join(own === undefined ? m.beforeKeys : [...m.beforeKeys, own], ">");
};
/** Whether the match shows `leaf` now: a zone it shows holds the pointer over its start box too. */
const isShown = (m, leaf) => activeLeaf(m.shown.active) === leaf;
/**
 * Where a zone holds the pointer: over its box, and, with hysteresis, while it is shown, over its box as shown and as it
 * started, grown by the stickiness, so a zone that reflows away from the pointer when its state is drawn never hands
 * back and forth.
 */
const holdOf = (m, leaf) => {
    const g = leaf.geom;
    if (g._tag !== "Zone" || g.effBox === undefined)
        return undefined;
    if (!m.kernel.hysteresis || !isShown(m, leaf))
        return g.effBox;
    return inflate(union(g.effBox, g.startBox) ?? g.effBox, m.feel.stickiness);
};
/**
 * A leaf's gap as the match sees it now: its effective target plus what it still owes. A zone's is 0 where it holds the
 * pointer (what a box first known from its render still owes, as that render's target does), and past that the
 * distance to where its state draws the grabbed point, as a state there has: a zone also takes the pointer where its
 * move draws the part.
 */
export const gapOf = (m, leaf, p) => {
    if (leaf.status._tag === "Bad")
        return Infinity;
    const g = leaf.geom;
    if (g._tag === "Point")
        return g.eff === undefined ? Infinity : hyp(g.eff, p) + leaf.penalty;
    const hold = holdOf(m, leaf);
    if (hold !== undefined && inBox(hold, p))
        return g.startBox === undefined ? leaf.penalty : 0;
    return g.reach === undefined ? Infinity : hyp(g.reach, p) + leaf.penalty;
};
const areaOf = (leaf) => leaf.geom._tag === "Zone" && leaf.geom.effBox !== undefined
    ? leaf.geom.effBox.width * leaf.geom.effBox.height
    : Infinity;
/**
 * Checks a state before it may be shown; a state that fails never wins. A state whose check gives back the start is
 * the start: drawn as the scene the drag started on, its target the grabbed point there.
 */
export const checked = (m, leaf) => {
    if (leaf.status._tag !== "Pending")
        return leaf.status._tag !== "Bad";
    const r = m.check(m.model, leaf.choice.action);
    if (r === undefined) {
        leaf.status = { _tag: "Bad" };
        return false;
    }
    if (!Equal.equals(r.next, m.model)) {
        leaf.status = { _tag: "Checked", next: r.next };
        return true;
    }
    leaf.same = true;
    leaf.status = { _tag: "Drawn", scene: m.scene, next: m.model };
    const g = leaf.geom;
    if (g._tag === "Point") {
        g.target = grabIn(m.scene, leaf.part, m.grab);
        g.eff ??= g.target;
    }
    else {
        g.box = g.startBox;
        g.effBox ??= g.box;
        g.reach = grabIn(m.scene, leaf.part, m.grab);
    }
    leaf.fade = 1;
    return true;
};
/** A weighted entry by its weight; `Array.max` keeps the first of equal weights. */
const BY_WEIGHT = /*#__PURE__*/ Order.mapInput(Order.Number, ([, w]) => w);
export const heaviestOf = (list) => Array.isReadonlyArrayNonEmpty(list) ? Array.max(list, BY_WEIGHT) : undefined;
const sameMember = (a, b) => a._tag === "Leaf" ? b._tag === "Leaf" && a.leaf === b.leaf : b._tag === "Vary" && a.vary === b.vary;
const sameHeaviest = (a, b) => a === undefined || b === undefined ? a === b : sameMember(a, b);
/** Whether two matches show the same state: the same leaf, vary, or between's heaviest member. */
export const sameActive = (a, b) => {
    switch (a._tag) {
        case "Empty":
            return b._tag === "Empty";
        case "Leaf":
            return b._tag === "Leaf" && a.leaf === b.leaf;
        case "Vary":
            return b._tag === "Vary" && a.vary === b.vary;
        case "Blended":
            return b._tag === "Blended" && a.id === b.id && sameHeaviest(a.heaviest, b.heaviest);
        default:
            return a;
    }
};
const stateResult = (c, s) => {
    const leaf = c.m.leaves.get(s.state.key);
    // A state its render or its check refused is never shown (C2), alone at the root as among others.
    if (leaf === undefined || leaf.status._tag === "Bad")
        return nothing();
    const gap = gapOf(c.m, leaf, c.p);
    return { gap, near: gap, area: areaOf(leaf), active: { _tag: "Leaf", leaf } };
};
const evalVary = (c, s) => {
    const v = c.m.varies.get(s.id);
    if (v === undefined)
        return nothing();
    // The numbers the solve answers, and those shown: on their way to them where a move ended the minimum it was in.
    const { q, aim } = solveShown(c.m, v, c.p);
    if (c.commit)
        showNumbers(v, q, aim, c.p);
    const at = predict(v, q) ?? v.grab ?? v.anchor?.grab;
    const gap = at === undefined ? Infinity : hyp(at, c.p);
    return { gap, near: gap, area: Infinity, active: { _tag: "Vary", vary: v } };
};
/** Whether the start's own state is what the match shows: nothing matched yet (the press), or the start's state. */
const startShown = (m) => {
    const active = m.shown.active;
    return active._tag === "Empty" || activeLeaf(active)?.same === true;
};
/**
 * The start's own state among a closest's results, at its first match (no winner yet) while the start is what shows,
 * as though it had won at the press: a state the start is held for, as a match shown is. Only a result near enough to
 * hold (`holds`) can be the start; one whose check is not known yet is checked, where the match keeps what it finds,
 * to see whether it gives back the start. A closest first reached while another state shows (a `whenFar` background
 * gone far to) holds nothing: its nearest wins.
 */
const startAmong = (c, results, holds) => Option.getOrUndefined(Array.findFirstIndex(results, (r) => {
    const leaf = r.active._tag === "Leaf" && holds(r) ? r.active.leaf : undefined;
    return leaf !== undefined && (leaf.same || (c.commit && checked(c.m, leaf) && leaf.same));
}));
/** Whether two results are states drawn at one place: one target point, or one zone's box, exactly. */
const onePlace = (a, b) => {
    const [x, y] = [activeLeaf(a.active)?.geom, activeLeaf(b.active)?.geom];
    if (x?._tag === "Point")
        return y?._tag === "Point" && x.eff !== undefined && Equal.equals(x.eff, y.eff);
    return x?._tag === "Zone" && y?._tag === "Zone" && x.effBox !== undefined && Equal.equals(x.effBox, y.effBox);
};
/** Whether a result is a zone's state where the zone holds the pointer (`holdOf`). */
const holding = (c, r) => {
    const hold = r?.active._tag === "Leaf" ? holdOf(c.m, r.active.leaf) : undefined;
    return hold !== undefined && inBox(hold, c.p);
};
/**
 * How far from the pointer a state's place is, where it draws the grabbed point, with what it still owes: a state's
 * gap; a zone's reach, wherever its box is.
 */
const placeGap = (c, r) => {
    const leaf = r.active._tag === "Leaf" ? r.active.leaf : undefined;
    if (leaf?.geom._tag !== "Zone")
        return leaf === undefined ? Infinity : r.gap;
    const reach = leaf.geom.reach;
    return reach === undefined ? Infinity : hyp(reach, c.p) + leaf.penalty;
};
/** The result whose place is nearest the pointer, within `within`, if any. */
const placeNear = (c, results, within) => {
    let [place, gap] = [-1, within];
    Array.forEach(results, (r, i) => {
        const d = placeGap(c, r);
        if (d < gap)
            [place, gap] = [i, d];
    });
    return place < 0 ? undefined : place;
};
/**
 * The nearest result, ties to the smaller zone, then to the first listed; but where that is a zone whose box holds the
 * pointer, the state whose place is nearest it within `within`, if any (`placeNear`): the pointer is where that state
 * draws the part. With that place.
 */
const nearestOf = (c, results, within) => {
    let [best, gap, area] = [-1, Infinity, Infinity];
    Array.forEach(results, (r, i) => {
        if (r.gap === Infinity || r.gap > gap || (r.gap === gap && r.area >= area))
            return;
        [best, gap, area] = [i, r.gap, r.area];
    });
    const place = placeNear(c, results, within);
    return { best: place !== undefined && holding(c, results[best]) ? place : best, place };
};
/**
 * Whether a zone shown gives up the pointer it holds to `b`: a smaller zone that holds it too, or the state whose place
 * is by it (`place`). A zone holds the pointer over its box, but not over a smaller zone inside it, nor within the
 * stickiness of where another move draws the part, which have no other way to take it (inside a zone its gap is 0);
 * unless its own place is within the stickiness too, where it holds as a state there does (`within`).
 */
const yields = (c, w, b, place, within) => holding(c, w) && placeGap(c, w) >= within && (place || (b !== undefined && b.area < w.area && holding(c, b)));
/**
 * The nearest result (`nearestOf`). With hysteresis the one shown keeps winning within `stickiness`, outright while it
 * is within `lockPast` of the pointer, and under tremor while it is a pick at all; at the first match the start's own
 * state is the one shown (drag-semantics 1). Off tremor, never against a state drawn at its place, at its gap: two
 * states the pointer cannot tell apart have no boundary between them for a hold to keep, and are the first listed's
 * from the pointer's next move, so they settle alike however their renders land (law 6), and a render landing at rest
 * changes nothing shown (law 2). Nor, a zone, where it yields (`yields`).
 */
const pick = (c, results, path, stickiness, lockPast) => {
    const { best, place } = nearestOf(c, results, stickiness);
    if (!c.m.kernel.hysteresis)
        return best;
    const b = results[best];
    const gap = b?.gap ?? Infinity;
    const was = c.m.winners.get(path) ??
        (startShown(c.m) ? startAmong(c, results, (r) => r.gap - gap < stickiness || r.gap <= lockPast) : undefined);
    const w = was === undefined ? undefined : results[was];
    if (was === undefined || w === undefined || w.gap === Infinity)
        return best;
    if (c.hold)
        return was;
    if (b !== undefined && w.gap === gap && onePlace(w, b))
        return best;
    if (yields(c, w, b, best === place, stickiness))
        return best;
    if (w.gap <= lockPast)
        return was;
    return w.gap - gap < stickiness ? was : best;
};
const leafAt = (r) => r === undefined ? undefined : activeLeaf(r.active);
const childResults = (c, nodes, path) => Array.map(nodes, (n, i) => (isState(n) ? stateResult(c, n) : evaluate(c, n, `${path}.${i}`)));
const evalClosest = (c, s, path) => {
    const results = childResults(c, s.nodes, path);
    const { feel } = c.m;
    const stickiness = s.stickiness === undefined ? feel.stickiness : s.stickiness * feel.scale;
    const lockPast = (s.lockPast ?? 0) * feel.scale;
    let best = pick(c, results, path, stickiness, lockPast);
    // A state is checked before it is first shown; one that fails is out, and the next nearest is tried.
    for (let leaf = leafAt(results[best]); c.commit && leaf !== undefined && !checked(c.m, leaf); leaf = leafAt(results[best])) {
        results[best] = nothing();
        best = pick(c, results, path, stickiness, lockPast);
    }
    if (c.commit && best >= 0) {
        if (c.m.winners.get(path) !== best)
            c.mods.within = Math.min(c.mods.within ?? Infinity, stickiness);
        c.m.winners.set(path, best);
    }
    const won = results[best];
    const near = nearOf(results);
    return won === undefined ? nothing(near) : { ...won, near };
};
/** A between's member as a result shows it: a drawn, checked leaf, or a vary whose render has landed. */
const memberOf = (c, r) => {
    if (r.gap === Infinity)
        return undefined;
    if (r.active._tag === "Vary") {
        return r.active.vary.scene === undefined
            ? undefined
            : { _tag: "Vary", vary: r.active.vary };
    }
    const leaf = activeLeaf(r.active);
    if (leaf === undefined || leafScene(leaf) === undefined || (c.commit && !checked(c.m, leaf)))
        return undefined;
    return { _tag: "Leaf", leaf };
};
/** Where a child's target sits, drawn or not: a leaf's point (none for a zone), a vary's solution's point. */
const pointIn = (active) => {
    if (active._tag === "Vary")
        return predict(active.vary, active.vary.params) ?? active.vary.grab;
    const leaf = activeLeaf(active);
    return leaf?.geom._tag === "Point" ? leaf.geom.eff : undefined;
};
/**
 * Whether a between's child is still to be placed: a state whose target is not known yet (guess-less), its render still
 * to land. A nested between is placed once each of its own children is. A vary always is: guessed, or anchored where
 * the press holds its grabbed point (`varyOf`). A state whose render has landed is placed, its target known or not:
 * one that draws no held part never will be, and the blend stands for the others.
 */
const unplaced = (active) => {
    if (active._tag === "Blended")
        return !active.placed;
    if (active._tag !== "Leaf")
        return false;
    const leaf = active.leaf;
    if (leaf.status._tag === "Bad" || leaf.status._tag === "Drawn")
        return false;
    return leaf.geom._tag === "Point" ? leaf.geom.eff === undefined : leaf.geom.effBox === undefined;
};
/** The children a between weighs: each with a target known and not refused, drawn or still to be. */
const weighable = (c, results) => Array.flatMap(results, (r) => {
    const member = memberOf(c, r);
    const refused = activeLeaf(r.active)?.status._tag === "Bad";
    return r.gap === Infinity || refused ? [] : [{ gap: r.gap, point: pointIn(r.active), member }];
});
const fadeOf = (member) => (member._tag === "Leaf" ? member.leaf.fade : 1);
/**
 * The members' weights at the pointer, out of a whole: every target a point, the hull and its Delaunay triangles weigh
 * every child with a target known, drawn or not, exact at each target (children sharing a point share its weight). Else
 * (a zone among them) inverse distance to the power `sharpness`, over the same children. A member weighs as its render
 * is admitted, fading in; a child still to be drawn weighs nothing, and what the members do not hold is the start's.
 */
const weighed = (c, children, sharpness) => {
    const distinct = [];
    const slot = Array.map(children, ({ point: q }) => {
        if (q === undefined)
            return -1;
        const i = Array.findFirstIndex(distinct, (d) => d.x === q.x && d.y === q.y);
        return Option.getOrElse(i, () => distinct.push(q) - 1);
    });
    const hull = Array.every(slot, (i) => i >= 0) && distinct.length > 1 ? Between.weightsAt(distinct, c.p) : undefined;
    const shared = Array.map(distinct, (_, i) => Array.filter(slot, (j) => j === i).length);
    const inverse = Array.map(children, ({ gap }) => 1 / Math.max(1e-6, gap) ** sharpness);
    const sum = Number.sumAll(inverse);
    return Array.flatMap(children, ({ member }, j) => {
        if (member === undefined)
            return [];
        const i = slot[j] ?? -1;
        const share = hull !== undefined ? (hull[i] ?? 0) / (shared[i] ?? 1) : (inverse[j] ?? 0) / sum;
        const w = fadeOf(member) * share;
        return w > 0 ? [[member, w]] : [];
    });
};
/** The between's blend by its join: a new state wanted where the weights have moved. */
const joined = (c, s, shares) => {
    if (s.join === undefined)
        return undefined;
    const known = c.m.blends.get(s.id);
    if (!c.commit)
        return known;
    const b = known ?? { choice: undefined, wanted: undefined, scene: undefined, sceneChoice: undefined };
    c.m.blends.set(s.id, b);
    const choice = joinedChoice(c.m, s.id, s.join, shares);
    if (choice !== undefined && choice.key !== b.choice?.key)
        [b.choice, b.wanted] = [choice, choice];
    return b;
};
/** Half a screen px: a pointer that moves less than it from where it last moved is at rest, as law 2 counts one. */
const REST_PX = 0.5;
/**
 * Where a between is read: where the pointer last moved past the jitter (`Memory.anchor`) while it rests within half a
 * screen px of there, as law 2 counts a rest; else where it is. Its weights can turn far faster than the pointer moves
 * (a target a px off the line through two others takes a quarter of the weight for a quarter px), so a rest's tremor
 * would move them; read where the pointer last moved, a rest moves none.
 */
const restingAt = (c) => hyp(c.pointer, c.m.anchor) < REST_PX * c.m.feel.scale
    ? { ...c, p: heldAt(c.m, c.m.anchor), pointer: c.m.anchor }
    : c;
const evalBetween = (at, s, path) => {
    const c = restingAt(at);
    // Every child first: a vary among them is solved for the pointer before the weights are read.
    const results = Array.map(s.nodes, (n, i) => evaluate(c, n, `${path}.${i}`));
    const near = nearOf(results);
    const gap = Array.reduce(results, Infinity, (g, r) => Math.min(g, r.gap));
    const children = weighable(c, results);
    const weights = weighed(c, children, s.sharpness);
    const members = Array.flatMap(children, ({ member }) => (member === undefined ? [] : [member]));
    const total = Array.reduce(weights, 0, (t, [, w]) => t + w);
    const heaviest = heaviestOf(weights);
    const placed = !Array.some(results, (r) => unplaced(r.active));
    // No member weighs yet: the blend is all the start's, still the between's own (its id), though no parent picks it.
    if (total === 0 || heaviest === undefined) {
        const start = {
            _tag: "Blended",
            id: s.id,
            heaviest: undefined,
            weights: [],
            members,
            held: 0,
            blend: undefined,
            placed
        };
        return { gap: Infinity, near, area: Infinity, active: start };
    }
    // The members' shares among themselves: what the join mixes and a drop lands by.
    const shares = Array.map(weights, ([member, w]) => [member, w / total]);
    const blend = joined(c, s, shares);
    return {
        gap,
        near,
        area: Infinity,
        active: {
            _tag: "Blended",
            id: s.id,
            heaviest: heaviest[0],
            weights: shares,
            members,
            held: Math.min(1, total),
            blend,
            placed
        }
    };
};
/** A custom operator picks among its children by what it sees of them: their distances, in screen px. */
const evalCustom = (c, s, path) => {
    const results = childResults(c, s.nodes, path);
    const near = nearOf(results);
    const was = c.m.winners.get(path);
    const held = c.hold && c.m.kernel.hysteresis && was !== undefined && (results[was]?.gap ?? Infinity) < Infinity;
    const chosen = held ? Option.fromUndefinedOr(was) : s.choose({
        pointer: c.pointer,
        distancesPx: Array.map(results, (r) => r.gap / c.m.feel.scale),
        shown: Option.fromUndefinedOr(was)
    });
    const i = Option.getOrElse(chosen, () => -1);
    const won = results[i];
    const leaf = won === undefined ? undefined : activeLeaf(won.active);
    if (won === undefined || (c.commit && leaf !== undefined && !checked(c.m, leaf)))
        return nothing(near);
    if (c.commit)
        c.m.winners.set(path, i);
    return { ...won, near };
};
/**
 * A `whenFar`'s gaps in the scene's px, the smaller first: each the spec's, else the feel's at the press, `farPx` out
 * and that less `stickinessPx` back (none below 0).
 */
const gapsOf = (c, s) => {
    const feel = c.m.feel;
    const outside = s.gapOut === undefined ? feel.far : s.gapOut * feel.scale;
    const inside = s.gapIn === undefined ? Math.max(0, feel.far - feel.stickiness) : s.gapIn * feel.scale;
    return [Math.min(inside, outside), Math.max(inside, outside)];
};
/**
 * A side of a `whenFar` the match does not show lets go of its picks (each `closest`'s and custom pick's winner below
 * it): a pick holds what it shows, so a side shown again picks afresh, as at the first match, holding the start only
 * where the start is what shows.
 */
const letGo = (c, side) => {
    if (!c.commit)
        return;
    for (const path of c.m.winners.keys()) {
        if (path === side || String.startsWith(path, `${side}.`))
            c.m.winners.delete(path);
    }
};
/**
 * The background past `gapOut` from the nearest target below, handed back inside `gapIn` (hysteresis, so a pointer on
 * the boundary never chatters); under tremor, whichever is on stays on. Without hysteresis it turns at `gapOut`. The
 * side not shown lets go of its picks.
 */
const evalWhenFar = (c, s, path) => {
    const r = evaluate(c, s.node, `${path}.s`);
    const wasFar = c.m.shown.far.has(path);
    const hysteresis = c.m.kernel.hysteresis;
    const [inside, outside] = gapsOf(c, s);
    const near = hysteresis && c.hold
        ? !wasFar
        : r.near <= (hysteresis && wasFar ? inside : outside);
    letGo(c, near ? `${path}.b` : `${path}.s`);
    if (near)
        return r;
    c.mods.far.add(path);
    return evaluate(c, s.background, `${path}.b`);
};
// Post-order pushes, so an inner `onDrop` or `during` runs before an outer one.
const evaluate = (c, s, path) => {
    switch (s._tag) {
        case "Fixed":
        case "Switch":
        case "DropTarget":
            return stateResult(c, s);
        case "Vary":
            return evalVary(c, s);
        case "Closest":
            return evalClosest(c, s, path);
        case "Between":
            return evalBetween(c, s, path);
        case "WhenFar":
            return evalWhenFar(c, s, path);
        case "Custom":
            return evalCustom(c, s, path);
        case "Floating":
            c.mods.floating = true;
            if (s.snap !== undefined)
                c.mods.snap ??= s.snap * c.m.feel.scale;
            return evaluate(c, s.node, path);
        case "OnDrop": {
            const r = evaluate(c, s.node, path);
            c.mods.onDrop.push(s.f);
            return r;
        }
        case "During": {
            const r = evaluate(c, s.node, path);
            c.mods.during.push(s.f);
            return r;
        }
        case "Chaining":
            c.mods.chaining = true;
            return evaluate(c, s.node, path);
        case "Transition":
            return evaluate(c, s.node, path);
        default:
            return s;
    }
};
/**
 * The state the pointer at `pointer` is matched to under the targets in force, every target measured from where it
 * holds the grabbed point (`heldAt`), and the modifiers over it.
 */
export const decide = (m, pointer, options) => {
    const mods = {
        far: new Set(),
        floating: false,
        snap: undefined,
        onDrop: [],
        during: [],
        chaining: false,
        within: undefined
    };
    const r = evaluate({ ...options, m, p: heldAt(m, pointer), pointer, mods }, m.root, "");
    return { active: r.active, ...mods };
};
