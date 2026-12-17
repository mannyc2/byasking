import type { Arranged, Prepared } from "./Graph.js";
/** A cell's part: its key, whether it holds a grid of its own, and whether it grows to fill its cells. */
export interface Item {
    /** Its part key. */
    readonly key: string;
    /** Whether it holds a grid of its own (a group, or a frame round a run of parts). */
    readonly grid: boolean;
    /** Whether it grows to fill its cells. */
    readonly fill: boolean;
    /** How many columns it spans, held to its grid's. */
    span: number;
    /** Its column, once placed. */
    col: number;
    /** Its row, once placed. */
    row: number;
    /** Its width, once sized. */
    w: number;
    /** Its height, once sized. */
    h: number;
}
/** A part for a grid, across `span` columns (one by default), not yet sized or placed. */
export declare const item: (key: string, grid: boolean, fill: boolean, span?: number) => Item;
/** How a grid's columns take their widths: all as wide as the widest share, or each its own track. */
export type Tracks = "equal" | "fit";
/**
 * Column widths for parts across `span` columns from `col` (each `w` wide, `gap` between columns), as a bounded
 * fixpoint: each column as wide as its widest one-column part, then each spanning part's shortfall shared among the
 * columns it spans in proportion to their widths (evenly among columns of no width), repeated until no part falls
 * short or `PASSES` run out, when each part's shortfall is shared evenly: widths only grow, so a part that fits keeps
 * fitting, and the last pass leaves none short. Says how many passes it took.
 */
export declare const fitTracks: (C: number, items: ReadonlyArray<{
    readonly col: number;
    readonly span: number;
    readonly w: number;
}>, gap: number) => {
    readonly widths: ReadonlyArray<number>;
    readonly passes: number;
};
/**
 * Each part's cells as a pin at their middle, and its size when it fills them: for the manual engine only. `kids` are
 * each grid's parts by its key (`""` the top), `columns` each grid's columns (absent, all in one row); with `stretch`, a
 * grid's columns and rows grow to fill the cells it is in. `gaps` are the room between columns and between rows
 * (absent, the node spacing).
 */
export declare const arrange: (kids: ReadonlyMap<string, ReadonlyArray<Item>>, columns: ReadonlyMap<string, number | undefined>, stretch: boolean, p: Prepared, [gap, down]?: readonly [number, number], tracks?: Tracks) => Arranged;
