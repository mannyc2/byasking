import { type Laid } from "./laid.js";
/**
 * Gives every node its key (its path from the root), its id and its parent, and every scene leaf the ids its marks
 * and groups are drawn with (`Laid.drawnAs`, where any differs from the id it was laid with). Returns every id given:
 * what a mark drawn beside a node's own steps aside from (`Ids.apart`).
 */
export declare const name: (root: Laid) => ReadonlySet<string>;
