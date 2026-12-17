/**
 * A press: a drag's memory built from its keyed spec, one leaf per discrete state with its guess, one memory per
 * `vary`, nothing drawn and, but for the start's own state, nothing checked (O(states)). The start's own state is
 * drawn already (the press's scene is its render), so where it has no guess the states with none are checked till it is
 * found, and its target is the grabbed point in that scene. A press shows the start till the pointer leaves the tremor
 * radius about it; a switch's or a rebase's new start is matched at once, at the pointer. Plain.
 */
import * as Scene from "@effect-diagram/scene/Scene";
import * as Array from "effect/Array";
import { checked, decide } from "./match.js";
import { emptyShown, grabIn, isFinitePoint, varyOf, zoneOf } from "./memory.js";
/** Where the undrawn leaves' targets are known at the press, as marks a spatial index reads (`Scene.index`). */
const targetsOf = (list) => ({
    ...Scene.empty(0, 0),
    marks: Array.flatMap(list, (leaf) => {
        const g = leaf.geom;
        const box = g._tag === "Point"
            ? g.eff === undefined ? undefined : { x: g.eff.x, y: g.eff.y, width: 0, height: 0 }
            : g.effBox;
        return box === undefined ? [] : [{ _tag: "Rect", id: leaf.key, role: "node", ...box }];
    })
});
/** Builds a drag's memory from its keyed spec. Plain, O(states). */
export const press = (o) => {
    const { model, scene, part } = o;
    const start = grabIn(scene, part, o.grab);
    const at = isFinitePoint(o.at) ? o.at : (start ?? { x: 0, y: 0 });
    const leaves = new Map();
    const varies = new Map();
    let chains = false;
    const addLeaf = (choice, geom, blended, follow) => void leaves.set(choice.key, {
        key: choice.key,
        choice,
        geom,
        follow,
        part: o.heldAfter === undefined ? part : o.heldAfter(part, choice.action, o.grab, model),
        same: false,
        penalty: 0,
        fade: 0,
        blended,
        status: { _tag: "Pending" }
    });
    const walk = (s, blended) => {
        switch (s._tag) {
            case "Fixed":
            case "Switch": {
                const known = leaves.get(s.state.key);
                if (known !== undefined)
                    return void (known.blended ||= blended);
                const eff = s._tag === "Fixed" ? s.guess : undefined;
                return addLeaf(s.state, { _tag: "Point", target: undefined, eff }, blended, s._tag === "Switch" ? s.follow : undefined);
            }
            case "DropTarget": {
                if (leaves.has(s.state.key))
                    return;
                const box = zoneOf(scene, s.zone);
                const geom = {
                    _tag: "Zone",
                    zone: s.zone,
                    zoneIn: s.in,
                    startBox: box,
                    box: s.in === "start" ? box : undefined,
                    effBox: box,
                    reach: undefined
                };
                return addLeaf(s.state, geom, false);
            }
            case "Vary":
                return void varies.set(s.id, varyOf(s, start));
            case "Closest":
            case "Custom":
                return Array.forEach(s.nodes, (c) => walk(c, blended));
            case "Between":
                return Array.forEach(s.nodes, (c) => walk(c, true));
            case "WhenFar":
                walk(s.node, blended);
                return walk(s.background, blended);
            case "Chaining":
                chains = true;
                return walk(s.node, blended);
            case "Floating":
            case "OnDrop":
            case "During":
            case "Transition":
                return walk(s.node, blended);
            default:
                return s;
        }
    };
    walk(o.root, false);
    const list = [...leaves.values()];
    const memory = {
        model,
        scene,
        part,
        grab: o.grab,
        offset: o.offset ?? (start === undefined ? { x: 0, y: 0 } : { x: at.x - start.x, y: at.y - start.y }),
        root: o.root,
        leaves,
        list,
        varies,
        winners: new Map(),
        blends: new Map(),
        check: o.check,
        keep: o.keep,
        chains,
        before: o.before,
        beforeKeys: o.beforeKeys ?? [],
        chain: o.chain,
        heldAfter: o.heldAfter,
        feel: o.feel,
        solver: o.solver,
        kernel: o.kernel,
        targets: targetsOf(list),
        pointer: at,
        anchor: at,
        trail: [],
        switched: undefined,
        t: o.t,
        matched: o.decide,
        shown: emptyShown(),
        display: undefined,
        hold: undefined
    };
    // The start's own state, unguessed, found by its check: drawn as the press's scene, its target the grabbed point.
    for (const leaf of list) {
        if (leaf.geom._tag === "Point" && leaf.geom.eff === undefined && checked(memory, leaf) && leaf.same)
            break;
    }
    if (o.decide)
        memory.shown = decide(memory, at, { commit: true, hold: false });
    return memory;
};
