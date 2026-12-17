/**
 * A value along a type's scale (a collection's `value`: `"value"`, `"values/0"` or `["x", "y"]`): a `vary` with no
 * guess, drawn exact and dropped rounded. A type that writes its own value drags uses `valueSpec`
 * (`Diagram.valueSpec`). Moved from v1's drag (B7). Plain.
 */
import * as Part from "@effect-diagram/doc/Part";
import * as Drag from "@effect-diagram/drag/Drag";
import * as Array from "effect/Array";
import * as Number from "effect/Number";
import * as Option from "effect/Option";
import * as String from "effect/String";
/** A strict RFC 6901 array index: `0`, or digits with no leading zero. */
const isIndex = (t) => /^(?:0|[1-9]\d*)$/.test(t);
/** `v` to `1 / prec`, where that is still exact; a number too large to round is itself. */
const roundAt = (v, prec) => Math.abs(v) < 1e15 / prec ? Math.round(v * prec) / prec : v;
/** Each axis's floor and ceiling as constraints on the numbers, met where they are at most `Drag.tolerance`. */
const boundsOf = (axes) => Array.flatMap(axes, (a, k) => {
    const { max, min } = a;
    return [
        ...(min === undefined ? [] : [(q) => min - (q[k] ?? a.value)]),
        ...(max === undefined ? [] : [(q) => (q[k] ?? a.value) - max])
    ];
});
/** The axes' numbers as a choice: each kept within its bounds (and to `renderPrec`), shown and keyed to `prec`. */
const valueVary = (axes, label, prec, renderPrec) => Drag.vary({
    params: Array.map(axes, (a) => a.value),
    action: (params) => {
        const values = Array.map(axes, (a, k) => {
            const raw = params[k];
            const bounded = Number.clamp(raw !== undefined && globalThis.Number.isFinite(raw) ? raw : a.value, {
                minimum: a.min ?? -Infinity,
                maximum: a.max ?? Infinity
            });
            return renderPrec !== undefined ? roundAt(bounded, renderPrec) : bounded;
        });
        const shown = Array.map(values, (v) => roundAt(v, prec));
        const patch = Array.map(axes, (a, k) => ({ op: "replace", path: a.path, value: values[k] ?? a.value }));
        return {
            key: `value:${Array.join(Array.map(shown, (v) => `${v}`), ",")}`,
            gesture: "value",
            label: label(shown),
            patch,
            layout: []
        };
    },
    constraints: boundsOf(axes),
    step: Array.map(axes, (a) => a.step)
});
/**
 * An axis nudged along the grid a drop rounds to: by a whole number of the grid's units, as near `step` as that comes
 * and one at least. Its value stays as it is, so a press draws it where it was: a nudge's drop rounds it to the grid.
 */
const onGrid = (a, prec) => ({
    ...a,
    step: Math.max(1, Math.round(a.step * prec)) / prec
});
/**
 * A value along scales the drag solves for, one number per axis, each at its pointer `path` from `value`, kept within
 * `min` and `max` and nudged by `step`. Its states are drawn to `fine` (a millionth of the grid a drop rounds to unless
 * given), so the slope read off them is true, and a drop rounds to `precision` (100: hundredths). The keys step a
 * whole number of that grid's units a key (`onGrid`) from the value as it is, which a press does not move: a key's
 * move is the edit its drop lands, rounded, as `Diagram.moves` offers it (`Drag.actionsOf` applies the drop's map).
 */
export const valueSpec = (axes, label, options) => {
    const prec = options?.precision ?? 100;
    const grid = Array.map(axes, (a) => onGrid(a, prec));
    return Drag.onDrop(valueVary(grid, label, prec, options?.fine ?? prec * 1e6), (choice) => ({
        ...choice,
        patch: Array.map(choice.patch, (op) => "value" in op && typeof op.value === "number" ? { ...op, value: roundAt(op.value, prec) } : op)
    }));
};
/** How many times what its collection's values come to a generated value may be set to. */
const MOST = 100;
/**
 * Whether a choice sets a generated value past its reach: to more than `MOST` times what its collection's values at
 * that field come to in `model`, the state the choice is made on (1 where they come to less: a key's nudge is 1 at
 * least). A generated value has no scale but its collection's own numbers, and a type draws it by its share of them (a
 * pie's slice, a sankey's flow), which no value takes past the whole: a pointer past where the whole puts the part has
 * the solve run on after it, each step a little nearer (a slice of 85 among 526 to 25,948,261.82). At the bound the
 * part is over 99% of them all. A target refuses such a choice as it refuses one the Schema fails (`dragTarget`'s
 * `apply`), so the vary, which has no constraint, keeps the numbers it had (drag's `kept`), as it does at the Schema's
 * floor. A value a type drags by a spec of its own, in a collection that names no value, is not judged.
 */
export const pastReach = (catalog, model, choice) => choice.gesture === "value" && Array.some(choice.patch, (op) => {
    if (op.op !== "replace" || typeof op.value !== "number")
        return false;
    const [collection, , ...field] = Option.getOrElse(Part.tokens(op.path), () => []);
    const value = Option.getOrUndefined(Array.findFirst(catalog.collections, (c) => c.key === collection))?.value;
    const fields = value === undefined ? [] : typeof value === "string" ? [value] : value;
    if (collection === undefined || !Array.contains(fields, Array.join(field, "/")))
        return false;
    const segs = Array.map(field, (t) => (isIndex(t) ? globalThis.Number(t) : t));
    const total = Number.sumAll(Array.map(Part.elementsOf(model, collection), (e) => {
        const v = Part.valueAt(e, segs);
        return typeof v === "number" && globalThis.Number.isFinite(v) ? Math.abs(v) : 0;
    }));
    return op.value > MOST * Math.max(1, total);
});
/** One or two values along the type's scale (`"value"`, `"values/0"`, or `["x", "y"]`): a vary with no guess. */
export const valueOf = (cx) => {
    const spec = cx.own.info.value;
    if (spec === undefined || cx.grab._tag === "End")
        return undefined;
    const axes = [];
    for (const s of typeof spec === "string" ? [spec] : spec) {
        const segs = Array.map(String.split(s, "/"), (t) => (isIndex(t) ? globalThis.Number(t) : t));
        const v0 = Part.valueAt(cx.element, segs);
        if (typeof v0 !== "number" || !globalThis.Number.isFinite(v0))
            return undefined;
        axes.push({
            path: Part.pointer([cx.part.collection, cx.part.id, ...segs]),
            value: v0,
            step: Math.max(1, Math.abs(v0) / 10)
        });
    }
    return valueVary(axes, (shown) => `Set ${cx.label} to ${Array.join(Array.map(shown, (v) => `${v}`), ", ")}`, 100, 100);
};
