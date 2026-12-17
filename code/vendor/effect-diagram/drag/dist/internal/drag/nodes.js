import * as Array from "effect/Array";
import { identity } from "effect/Function";
import * as Inspectable from "effect/Inspectable";
import * as Number from "effect/Number";
import * as Pipeable from "effect/Pipeable";
import * as Predicate from "effect/Predicate";
import { SpecTypeId, tolerance } from "./dragTypes.js";
/** The node behind a public spec. */
export class SpecImpl extends Pipeable.Class {
    node;
    [SpecTypeId] = {
        _S: identity,
        _A: identity
    };
    constructor(node) {
        super();
        this.node = node;
    }
    toJSON() {
        return { _id: "Drag.Spec", node: this.node._tag };
    }
    toString() {
        return Inspectable.toStringUnknown(this.toJSON());
    }
    [Inspectable.NodeInspectSymbol]() {
        return this.toJSON();
    }
}
export const make = (node) => new SpecImpl(node);
/** A spec that reaches nothing: what a value that only claims the brand stands for. */
const none = () => ({ _tag: "Closest", nodes: [], stickiness: 0 });
export const isSpec = (u) => Predicate.hasProperty(u, SpecTypeId) && Predicate.isObject(u[SpecTypeId]);
const isMade = (spec) => Predicate.hasProperty(spec, "node");
export const nodeOf = (spec) => (isMade(spec) ? spec.node : none());
/**
 * A vary's numbers, `from` where they stand (its spec's unless given), with number `i` nudged by `sign` steps (8
 * unless given), `shift` times.
 */
export const nudged = (node, i, sign, shift = 1, from = node.params) => Array.map(from, (x, j) => (j === i ? x + sign * shift * (node.step?.[j] ?? 8) : x));
/** Whether some numbers meet a vary's constraints, to the one tolerance the solver and `reach` share. */
export const fitsConstraint = (node, q) => node.constraint === undefined || Array.every(node.constraint(q), Number.isLessThanOrEqualTo(tolerance));
export const isState = (s) => s._tag === "Fixed" || s._tag === "Switch" || s._tag === "DropTarget";
/** A written state keyed: the target's key, else the author's, else `fallback` (its place in the spec). */
export const choiceOf = (keys, w, fallback) => {
    const key = keys.keyOf?.(w.action) ?? w.key ?? fallback;
    return { key, label: keys.labelOf?.(w.action) ?? w.label ?? key, action: w.action };
};
/**
 * A written spec keyed for the engine: every state's key and words read off the target. A state with no key of its
 * own or the target's is keyed by its path in the spec, so two of them never share a key; a vary's and a between's
 * own id is their path.
 */
export const resolve = (root, keys) => {
    const go = (n, path) => {
        switch (n._tag) {
            case "Fixed":
            case "DropTarget":
                return { ...n, state: choiceOf(keys, n.state, `state:${path}`) };
            case "Switch":
                return { ...n, state: choiceOf(keys, n.state, `switch:${path}`) };
            case "Vary": {
                const id = `vary:${path}`;
                return { ...n, id, state: (q) => choiceOf(keys, n.state(q), id) };
            }
            case "Between":
                return { ...n, id: `between:${path}`, nodes: Array.map(n.nodes, (c, i) => go(c, `${path}.${i}`)) };
            case "Closest":
            case "Custom":
                return { ...n, nodes: Array.map(n.nodes, (c, i) => go(c, `${path}.${i}`)) };
            case "WhenFar":
                return { ...n, node: go(n.node, `${path}.0`), background: go(n.background, `${path}.1`) };
            case "OnDrop":
                return {
                    _tag: "OnDrop",
                    node: go(n.node, `${path}.0`),
                    f: (c, model) => {
                        const next = n.f({ action: c.action, key: c.key, label: c.label }, model);
                        return next.action === c.action ? c : choiceOf(keys, next, `${c.key}:dropped`);
                    }
                };
            case "Floating":
            case "During":
            case "Chaining":
            case "Transition":
                return { ...n, node: go(n.node, `${path}.0`) };
            default:
                return n;
        }
    };
    return go(root, "0");
};
/**
 * Every state a keyed spec reaches, each key once, in the keyboard's order: a vary offers its numbers nudged by a step
 * each way, within its constraints, each keyed by the target or else by its nudge (never by its numbers). From a state
 * given (`from`), each is mapped as a drop there lands it (`OnDrop`'s maps, the innermost first), as a drop reads it.
 */
export const reach = (root, keys, from, shift = 1) => {
    const out = [];
    const seen = new Set();
    const add = (c0, drops) => {
        const c = from === undefined ? c0 : Array.reduceRight(drops, c0, (c, f) => f(c, from.state));
        if (seen.has(c.key))
            return;
        seen.add(c.key);
        out.push(c);
    };
    const nudges = (s, drops) => Array.forEach(s.params, (_, i) => {
        for (const sign of [-1, 1]) {
            const q = nudged(s, i, sign, shift);
            if (!fitsConstraint(s, q))
                continue;
            const c = s.state(q);
            add(keys.keyOf === undefined ? { ...c, key: `${s.id}/${i}${sign > 0 ? "+" : "-"}` } : c, drops);
        }
    });
    const walk = (s, drops) => {
        switch (s._tag) {
            case "Fixed":
            case "Switch":
            case "DropTarget":
                return add(s.state, drops);
            case "Vary":
                return nudges(s, drops);
            case "Closest":
            case "Between":
            case "Custom":
                return Array.forEach(s.nodes, (n) => walk(n, drops));
            case "WhenFar":
                walk(s.node, drops);
                return walk(s.background, drops);
            case "OnDrop":
                return walk(s.node, [...drops, s.f]);
            case "Floating":
            case "During":
            case "Chaining":
            case "Transition":
                return walk(s.node, drops);
            default:
                return s;
        }
    };
    walk(root, []);
    return out;
};
/** The transitions a spec asks for: the first `withDropTransition` and `withBranchTransition` on its tree. */
export const transitions = (root) => {
    const out = {};
    const walk = (s) => {
        if (out.drop !== undefined && out.branch !== undefined)
            return;
        switch (s._tag) {
            case "Fixed":
            case "Vary":
            case "DropTarget":
            case "Switch":
                return;
            case "Closest":
            case "Between":
            case "Custom":
                return Array.forEach(s.nodes, walk);
            case "WhenFar":
                walk(s.node);
                return walk(s.background);
            case "Transition":
                out[s.which] ??= s.options;
                return walk(s.node);
            case "Floating":
            case "OnDrop":
            case "During":
            case "Chaining":
                return walk(s.node);
            default:
                return s;
        }
    };
    walk(root);
    return out;
};
