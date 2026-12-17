/** The views' memo tables: a value made once for a key, and a value made once for a list of keys. */
import * as Array from "effect/Array";
import * as Predicate from "effect/Predicate";
export const memo = (map, key, make) => {
    let v = map.get(key);
    if (v === undefined)
        map.set(key, v = make());
    return v;
};
/** An empty table. */
export const keyed = () => ({ objects: new WeakMap(), values: new Map() });
const under = (table, key) => Predicate.isObjectKeyword(key) ? memo(table.objects, key, (keyed)) : memo(table.values, key, (keyed));
/** The value made once for `keys`, in their order: the same keys again give the value made the first time. */
export const memoAll = (table, keys, make) => {
    const leaf = Array.reduce(keys, table, under);
    return (leaf.made ??= { value: make() }).value;
};
