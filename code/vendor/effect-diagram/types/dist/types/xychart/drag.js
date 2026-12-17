import { valueDrag } from "@effect-diagram/core/kit/Draw";
import * as Array from "effect/Array";
import * as JsonPointer from "effect/JsonPointer";
import * as Number from "effect/Number";
import * as Option from "effect/Option";
import { LARGEST } from "./prep.js";
/** `v` rounded to `1 / prec`, where that is exact enough to matter. */
const roundAt = (v, prec) => Math.abs(v) < 1e15 / prec ? Math.round(v * prec) / prec : v;
/** The row a part names, with its first value, when that is a finite number. */
const valued = (model, id) => Option.flatMap(Array.findFirst(model.rows, (r) => r.label === id), (row) => {
    const v0 = row.values[0];
    return typeof v0 === "number" && globalThis.Number.isFinite(v0) ? Option.some([row, v0]) : Option.none();
});
/**
 * A twentieth of the span of the first values (with the axis's bounds, and zero under bars), else a tenth of the
 * value, rounded to hundredths when that is coarse enough; no more than `room` when the axis is fixed.
 */
const stepOf = (model, v0, room) => {
    const yMin = model.y?.min;
    const yMax = model.y?.max;
    const vals = Array.flatMap(model.rows, (r) => {
        const v = r.values[0];
        return typeof v === "number" && globalThis.Number.isFinite(v)
            ? [Number.clamp(v, { minimum: -LARGEST, maximum: LARGEST })]
            : [];
    });
    const bar = model.series[0]?.kind === "bar";
    const spanLo = Math.min(Number.ReducerMin.combineAll(vals), bar && yMin === undefined ? 0 : Infinity, yMin ?? Infinity);
    const spanHi = Math.max(Number.ReducerMax.combineAll(vals), bar && yMax === undefined ? 0 : -Infinity, yMax ?? -Infinity);
    const raw = globalThis.Number.isFinite(spanHi - spanLo) && spanHi > spanLo
        ? (spanHi - spanLo) / 20
        : Math.abs(Number.clamp(v0, { minimum: -LARGEST, maximum: LARGEST })) / 10;
    return Number.clamp(raw >= 0.05 ? roundAt(raw, 100) : raw || 1, { minimum: 0.000001, maximum: room ?? 1e+299 });
};
/** A row's value drag, as `valueSpec`'s arguments: on a single-series chart, its first value within the axis. */
const valueOf = (model, part) => part.collection !== "rows" || model.series.length !== 1
    ? Option.none()
    : Option.map(valued(model, part.id), ([row, v0]) => {
        const bound = Math.max(LARGEST, Math.abs(v0));
        const yMin = model.y?.min;
        const yMax = model.y?.max;
        const fixed = yMin !== undefined && yMax !== undefined && yMin < yMax;
        const [min, max] = fixed ? [Math.min(yMin, v0), Math.max(yMax, v0)] : [-bound, bound];
        const step = stepOf(model, v0, fixed ? (max - min) / 2 : undefined);
        return [
            [{ path: `/rows/${JsonPointer.escapeToken(row.label)}/values/0`, value: v0, min, max, step }],
            ([shown = v0]) => `Set ${row.label} to ${shown}`,
            { precision: step < 0.05 ? 1e6 : 100 }
        ];
    });
/** A single-series row's own drag (`Diagram.Options.drag`); any other part's, the generated ones. */
export const drag = /*#__PURE__*/ valueDrag(valueOf);
