import * as Option from "effect/Option";
import * as String from "effect/String";
import { boxesOf } from "../drawing/parts.js";
import { memo } from "../memo.js";
const idOf = (key) => Option.match(String.indexOf(key, "/"), { onNone: () => key, onSome: (i) => String.slice(key, i + 1) });
const baseId = (key) => String.replace(idOf(key), /#\d+$/, "");
const contains = (outer, inner) => outer.x <= inner.x && outer.y <= inner.y && outer.x + outer.width >= inner.x + inner.width &&
    outer.y + outer.height >= inner.y + inner.height;
/** The parts a pin keeps lit: the part, the lines that touch it (stripping `#N` duplicate suffix, #18), its holders. */
const tiesOf = (scene, part) => {
    const keep = new Set([part]);
    const all = boxesOf(scene);
    const partBase = baseId(part);
    const partEnds = String.split(partBase, "->");
    const box = all.get(part)?.box;
    for (const [key, { role, box: b }] of all) {
        const id = baseId(key);
        const [from, to] = String.split(id, "->");
        const touches = to !== undefined ? from === partBase || to === partBase : partEnds.includes(id);
        if (touches || ((role === "group" || role === "lane") && box !== undefined && contains(b, box)))
            keep.add(key);
    }
    for (const key of [...keep]) {
        const [from, to] = String.split(baseId(key), "->");
        if (to !== undefined && key !== part) {
            for (const k of all.keys())
                if (baseId(k) === from || baseId(k) === to)
                    keep.add(k);
        }
    }
    for (const m of scene.marks)
        if (m.part !== undefined && m.parts?.includes(part))
            keep.add(m.part);
    return keep;
};
// Benign memo (PAT-19): a pure function of its key, so a copy or a proxy of the key only misses the cache.
const ties = /*#__PURE__*/ new WeakMap();
export const tied = (scene, part) => memo(memo(ties, scene, () => new Map()), part, () => tiesOf(scene, part));
