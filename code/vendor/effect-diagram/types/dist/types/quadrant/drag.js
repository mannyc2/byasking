import { valueDrag } from "@effect-diagram/core/kit/Draw";
import * as Array from "effect/Array";
import * as JsonPointer from "effect/JsonPointer";
import * as Option from "effect/Option";
/** A point's value drag, as `valueSpec`'s arguments: x and y in `[0, 1]`, a twentieth a key. */
const valueOf = (model, part) => Option.map(part.collection === "points" ? Array.findFirst(model.points, (q) => q.label === part.id) : Option.none(), (p) => {
    const at = (field) => `/points/${JsonPointer.escapeToken(p.label)}/${field}`;
    return [
        [
            { path: at("x"), value: p.x, min: 0, max: 1, step: 0.05 },
            { path: at("y"), value: p.y, min: 0, max: 1, step: 0.05 }
        ],
        ([x = p.x, y = p.y]) => `Set ${p.label} to ${x} across and ${y} up`,
        { precision: 1000, fine: 1e9 }
    ];
});
/** The point's own drag (`Diagram.Options.drag`); any other part's, the generated ones. */
export const drag = /*#__PURE__*/ valueDrag(valueOf);
