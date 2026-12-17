import * as Scene from "@effect-diagram/scene/Scene";
export interface Subset {
    readonly sets: ReadonlyArray<string>;
    readonly size: number;
}
export interface Circle {
    readonly id: string;
    x: number;
    y: number;
    readonly r: number;
}
/** The point inside all of a region's circles and outside the rest farthest from their outlines, and how far. */
export interface Spot {
    readonly x: number;
    readonly y: number;
    readonly margin: number;
}
/** One key for a list of set ids, in any order: each id after its length, so no two lists share one. */
export declare const keyOf: (ids: ReadonlyArray<string>) => string;
/**
 * The roomiest point of a region: the smallest of its circles sampled on a grid, then a walk uphill from the best
 * sample. Ties go to the point nearest the region's middle, so a symmetric arrangement gets symmetric words.
 */
export declare const spot: (circles: ReadonlyArray<Circle>, inside: ReadonlyArray<number>, outside: ReadonlyArray<number>) => {
    x: number;
    y: number;
    margin: number;
};
/**
 * One circle per set, with areas in proportion to the sets' sizes and each pair as far apart as its overlap asks:
 * one, two and three sets exactly, more by relaxing a ring of circles toward those distances. Lengths are in units
 * of the square root of a size.
 */
export declare const circles: (subsets: ReadonlyArray<Subset>) => Array<Circle>;
/** The outline of the region all the given circles share, or undefined when they share none. */
export declare const region: (list: ReadonlyArray<Circle>) => Scene.Outline | undefined;
