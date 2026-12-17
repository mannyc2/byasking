import { type Laid } from "./laid.js";
import type { Node } from "./node.js";
import type { BoxConstraints } from "./visualTypes.js";
interface Entry {
    readonly node: Node;
    readonly c: BoxConstraints;
    readonly prefix: string;
    readonly laid: Laid;
}
/** A cache of one preparation: what it found from the last one, and what it keeps for the next. */
export interface Store {
    /** What the look and the metrics were: a kept subtree is reused only under the same. */
    readonly env: readonly [look: unknown, metrics: unknown];
    readonly previous: ReadonlyMap<number, ReadonlyArray<Entry>> | undefined;
    readonly next: Map<number, Array<Entry>>;
}
/** A cache for one preparation, reusing a previous one's entries when they were made under the same look and metrics. */
export declare const make: (env: readonly [unknown, unknown], previous: Store | undefined) => Store;
/** A kept layout of the node, as a fresh copy, when there is one. */
export declare const get: (store: Store, node: Node, c: BoxConstraints, prefix: string) => Laid | undefined;
/** Keeps a copy of a node's layout. */
export declare const put: (store: Store, node: Node, c: BoxConstraints, prefix: string, laid: Laid) => void;
export {};
