/**
 * Refs, anchors and relations: the names a visual's nodes are bound to, the points on them connectors and places
 * reach, and the Bluefish relations between them. A ref compares by its name (and its `select`), a relation by its
 * fields; both are inspectable.
 *
 * Names: which laid-out node a ref names, as seen from somewhere in the tree. A name bound under `qualify(p)` is
 * `p.name`; from inside the same prefix it is found by its short name too (the innermost prefix first). A `localize`d
 * subtree's names are seen only from inside it.
 */
import * as Array from "effect/Array";
import * as Equal from "effect/Equal";
import * as Hash from "effect/Hash";
import * as Inspectable from "effect/Inspectable";
import * as Predicate from "effect/Predicate";
import * as String from "effect/String";
import { fail, nameOf } from "./arrange.js";
import { holds, qualified } from "./laid.js";
import { fieldsHash, sameFields } from "./node.js";
import { RefTypeId, RelationTypeId } from "./visualTypes.js";
const RefProto = {
    toJSON() {
        return { _id: "VisualRef", id: this.id };
    },
    toString() {
        return `Ref(${this.id})`;
    },
    [Inspectable.NodeInspectSymbol]() {
        return this.toJSON();
    },
    [Equal.symbol](that) {
        return isRef(that) && that.id === this.id && that.select === this.select;
    },
    [Hash.symbol]() {
        return Hash.string(this.id);
    }
};
/** Whether a value is a ref. */
export const isRef = (u) => Predicate.hasProperty(u, RefTypeId) && u[RefTypeId] === RefTypeId;
const SPOTS = [
    "top",
    "right",
    "bottom",
    "left",
    "center",
    "topLeft",
    "topRight",
    "bottomLeft",
    "bottomRight"
];
/** A ref binding `name`, with an optional box of the prepared visual to use for it. */
export const ref = (name, options) => {
    const out = Object.assign(Object.create(RefProto), {
        [RefTypeId]: RefTypeId,
        id: name,
        ...(options?.select === undefined ? {} : { select: options.select })
    });
    for (const spot of SPOTS)
        out[spot] = { _tag: "AnchorRef", ref: out, spot };
    out.angle = (deg) => ({ _tag: "Angle", ref: out, deg });
    return out;
};
/** The point between two anchors at `t` (0 at `a`, 1 at `b`). */
export const lerp = (a, b, t) => ({ _tag: "Lerp", a, b, t });
/** TikZ's `-|`: across from `a` to `b`'s x, keeping `a`'s y. */
export const hv = (a, b) => ({ _tag: "Hv", a, b });
/** TikZ's `|-`: keeping `a`'s x, at `b`'s y. */
export const vh = (a, b) => ({ _tag: "Vh", a, b });
/** An anchor moved by `dx`, `dy`. */
export const offset = (base, dx, dy) => ({ _tag: "Offset", base, dx, dy });
const RelationProto = {
    toJSON() {
        return { _id: "VisualRelation", _tag: this._tag, id: this.id, claims: this.claims };
    },
    toString() {
        return Inspectable.toStringUnknown(this.toJSON());
    },
    [Inspectable.NodeInspectSymbol]() {
        return this.toJSON();
    },
    [Equal.symbol](that) {
        return isRelation(that) && sameFields(this, that);
    },
    [Hash.symbol]() {
        return fieldsHash(this);
    }
};
/** Whether a value is a relation. */
export const isRelation = (u) => Predicate.hasProperty(u, RelationTypeId) && u[RelationTypeId] === RelationTypeId;
/** Whether a relation is one of the kinds this module makes. */
export const isAnyRelation = (r) => r._tag === "Align" || r._tag === "Distribute" || r._tag === "Surround";
const relation = (fields) => Object.assign(Object.create(RelationProto), { [RelationTypeId]: RelationTypeId, ...fields });
const names = (refs) => Array.join(Array.map(refs, (r) => r.id), ",");
const claimsOf = (id, refs, dimension) => Array.map(refs, (node) => ({ relation: id, node, dimension }));
/**
 * Refs aligned on an axis: to the first (each other ref's axis is claimed), or to the least, greatest or mean value
 * among them (every ref's is claimed).
 */
export const align = (axis, refs, options) => {
    const guide = options?.guide ?? "first";
    const id = options?.id ?? `align.${axis}(${names(refs)})`;
    const moved = guide === "first" ? Array.drop(refs, 1) : refs;
    return relation({ _tag: "Align", id, axis, refs, guide, claims: claimsOf(id, moved, axis) });
};
/**
 * Refs spaced along an axis in the order given: the first stays and each next one starts `spacing` after the one
 * before; with `"even"` the first and last stay and those between get equal gaps.
 */
export const distribute = (axis, refs, options) => {
    const id = options.id ?? `distribute.${axis}(${names(refs)})`;
    const moved = options.spacing === "even" ? Array.drop(Array.dropRight(refs, 1), 1) : Array.drop(refs, 1);
    return relation({
        _tag: "Distribute",
        id,
        axis,
        refs,
        spacing: options.spacing,
        claims: claimsOf(id, moved, axis === "horizontal" ? "left" : "top")
    });
};
/** A frame drawn around refs, with padding and a label: it moves none of them, so it claims nothing of theirs. */
export const surround = (refs, options) => relation({
    _tag: "Surround",
    id: options?.id ?? `surround(${names(refs)})`,
    refs,
    options: options ?? {},
    claims: []
});
/**
 * Indexes a subtree's names (its root's own left out when `withRoot` is false), as seen from `from` (from outside the
 * subtree when none). A sealed node shows its own names and closes over the rest unless it holds `from`: the subtree's
 * root too, so a localized visual prepared on its own shows nothing inside it.
 */
export const index = (root, from, withRoot) => {
    const out = new Map();
    const add = (key, l) => {
        const list = out.get(key);
        if (list === undefined)
            out.set(key, [l]);
        else if (!list.includes(l))
            list.push(l);
    };
    const visit = (l, top) => {
        if (!top || withRoot) {
            for (const n of l.names)
                add(n, l);
            if (l.ownId !== undefined && !l.names.includes(l.ownId))
                add(`#${l.ownId}`, l);
        }
        if (l.sealed && (from === undefined || !holds(l, from)))
            return;
        for (const c of l.children)
            visit(c, false);
    };
    visit(root, true);
    return out;
};
/** The names a short name may be from inside a prefix: the innermost first. */
const candidates = (prefix, name) => {
    const parts = prefix === "" ? [] : String.split(prefix, ".");
    return [
        ...Array.makeBy(parts.length, (i) => qualified(Array.join(Array.take(parts, parts.length - i), "."), name)),
        name
    ];
};
/** The node a name names from inside a prefix, if exactly one. */
export const find = (idx, prefix, name) => {
    for (const key of candidates(prefix, name)) {
        const found = idx.get(key);
        if (found !== undefined && found.length > 0)
            return found.length === 1 ? found[0] : "ambiguous";
    }
    return undefined;
};
/** The node a ref names, or `Unresolved`. */
export const resolve = (idx, prefix, name, owner) => {
    const found = find(idx, prefix, name);
    if (found === "ambiguous")
        return fail("Unresolved", name, [], [owner], `"${name}" names more than one node`);
    if (found === undefined)
        return fail("Unresolved", name, [], [owner], `no node is bound to "${name}" here`);
    return found;
};
/** What to call a node in a diagnostic. */
export const call = nameOf;
