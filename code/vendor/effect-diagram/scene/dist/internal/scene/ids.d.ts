/** A node's id by its number under its parent's: `v.0` under `v`. */
export declare const child: (parent: string, index: number) => string;
/** The id of a mark something draws beside its own, by its role: `e1.label`, `e1.gap`, `e1.head0`. */
export declare const sub: (id: string, role: string) => string;
/** An id a scene brings, scoped under the stem it is drawn with: `x/m`. */
export declare const under: (stem: string, id: string) => string;
/** Whether an id is one scoped under the stem (`under`). */
export declare const isUnder: (stem: string, id: string) => boolean;
/** Whether an id is the stem or one scoped under it. */
export declare const within: (stem: string, id: string) => boolean;
/** The `n`th drawing of an id: `card:a#2`. */
export declare const nth: (id: string, n: number) => string;
/** The first `nth` drawing of an id, from 2, that `taken` does not hold. */
export declare const again: (id: string, taken: (id: string) => boolean) => string;
/** An id, or while `taken` holds it, its first `nth` drawing that `taken` does not hold (`again`). */
export declare const apart: (taken: ReadonlySet<string>, id: string) => string;
