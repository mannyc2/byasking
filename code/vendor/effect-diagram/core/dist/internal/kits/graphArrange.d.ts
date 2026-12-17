/**
 * Between measuring and painting: what a type settles once its parts are measured (`Arranged`), applied before
 * layout, and the engine's places after it: from the margin and below the title, nudged, with repeated pairs bowed
 * apart and line ends clipped to outlines that are not boxes.
 */
import type * as Layout from "@effect-diagram/layout/Layout";
import type { Box } from "./dodge.js";
import type { Prep } from "./graphPrepare.js";
/** What a type settles once its parts are measured, before layout: sizes to grow nodes to, and rules by part key. */
export interface Arranged {
    /** Sizes to grow nodes to, by part key; a node never shrinks. */
    readonly sizes?: ReadonlyMap<string, readonly [number, number]> | undefined;
    /** Layout rules by part key, ahead of the author's. */
    readonly rules?: ReadonlyArray<Layout.Rule> | undefined;
}
/** Each node grown to at least the size `a` gives it, and `a`'s rules ahead of the author's. */
export declare const arranged: (p: Prep, a: Arranged) => Prep;
/**
 * The engine's places from the margin and below the title, nudged, with repeated pairs bowed apart and line ends
 * clipped to non-rectangular outlines.
 */
export declare const place: (p: Prep, placed: Layout.Placed) => {
    placed: Layout.Placed;
    x: Float64Array<ArrayBuffer>;
    y: Float64Array<ArrayBuffer>;
    labels: Float64Array<ArrayBuffer>;
    routes: number[][];
    boxOf: (key: string) => Box | undefined;
    clip: (r: Array<number>, end: boolean, key: string) => void;
};
export type Placed = ReturnType<typeof place>;
