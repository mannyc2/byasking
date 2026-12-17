import * as Array from "effect/Array";
import { kidsOf } from "../../../kit/Tree.js";
import { lossy, uniqueId } from "./text.js";
/** A tree state with nothing read. */
export const initTree = () => ({ items: [], spans: [], open: [], ids: new Set() });
/**
 * An item at `level`: closes the open items at that level or deeper, takes a unique id from `raw` (`uniqueId`), and
 * returns it with its parent's, the last item still open. `open` leaves it open for deeper lines.
 */
export const pushTree = (s, level, raw, open = true) => {
    while ((s.open.at(-1)?.level ?? -Infinity) >= level)
        s.open.pop();
    const parent = s.open.at(-1)?.id;
    const id = uniqueId(s.ids, raw);
    if (open)
        s.open.push({ id, level });
    return [id, parent];
};
/** A header that may come once: a second fails the line as `<words[0]> is the header, not <what>`. */
export const onceHeader = (words, what) => ({
    pattern: "{kw}",
    slots: { kw: { _tag: "Word", of: words } },
    read: (s, _, cx) => (s.headed ? cx.fail(`${words[0]} is the header, not ${what}`) : void (s.headed = true))
});
/** Reports `lossy` when the id `orig` reads back as another (`readBack`), at its pointer in `coll`. */
export const checkId = (readBack, orig, coll, report) => {
    if (readBack !== orig)
        lossy({ report }, `${orig} reads back as ${readBack}`, `/${coll}/${orig}`);
};
/**
 * Walks a parent-map tree from its roots, depth first (`kidsOf`): `each` gets an item, a call that walks its children,
 * whether it has any, and a unique-id maker for what it writes.
 */
export const writeTree = (items, each) => {
    const kids = kidsOf(items);
    const given = new Set();
    const next = (raw) => uniqueId(given, raw);
    const walk = (n) => {
        const children = kids.get(n.id) ?? [];
        each(n, () => Array.forEach(children, walk), children.length > 0, next);
    };
    for (const root of kids.get(undefined) ?? [])
        walk(root);
};
