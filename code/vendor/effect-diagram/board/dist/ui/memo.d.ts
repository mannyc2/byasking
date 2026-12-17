export declare const memo: <K, V>(map: {
    get(k: K): V | undefined;
    set(k: K, v: V): unknown;
}, key: K, make: () => V) => V;
/**
 * A table of values by a list of keys, a level per key, each key told by identity: an object's level is held weakly
 * (a model no one holds takes what was made for it along), any other value's by the value. It numbers no object, so
 * it keeps no count.
 */
export interface Keyed<V> {
    readonly objects: WeakMap<object, Keyed<V>>;
    readonly values: Map<unknown, Keyed<V>>;
    made?: {
        readonly value: V;
    };
}
/** An empty table. */
export declare const keyed: <V>() => Keyed<V>;
/** The value made once for `keys`, in their order: the same keys again give the value made the first time. */
export declare const memoAll: <V>(table: Keyed<V>, keys: ReadonlyArray<unknown>, make: () => V) => V;
