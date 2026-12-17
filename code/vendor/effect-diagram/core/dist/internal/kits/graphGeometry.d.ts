/**
 * The geometry the graph kit's stages share: the look's outlines parsed once and kept by path (`parse`), the room a
 * shape holds round a text (`sizeOf`), and lines as flat chains of cubics: points along them, their tangents and
 * crossings, routes restyled, and ends drawn back.
 */
import * as Geometry from "@effect-diagram/scene/Geometry";
import type * as Text from "@effect-diagram/text/Text";
import { type SubPath } from "./draw.js";
export type Pt = readonly [x: number, y: number];
/** Small round marks with their label underneath. */
export declare const DOTS: ReadonlyArray<string>;
/** What a path's work is kept in: a value by path. */
export interface Kept<A> {
    readonly get: (key: string) => A | undefined;
    readonly set: (key: string, value: A) => void;
}
/**
 * Outlines flattened, and the box each holds (it does not depend on the text), by path: drawings reuse them. The
 * parse itself is `Geometry.parsePath`'s, which keeps its own.
 */
export declare const FLAT: Kept<ReadonlyArray<number>>;
export declare const FITS: Kept<{
    bx: number;
    by: number;
    cx: number;
    cy: number;
}>;
export declare const once: <A>(cache: Kept<A>, key: string, make: (key: string) => A) => A;
/** The room a group's icon takes before its caption: a line of the caption, and 4 px. */
export declare const icon: (g: {
    readonly icon?: string | undefined;
    readonly text?: Text.Box | undefined;
}) => number;
/** Shapes whose lines end at their box, not at an outline. */
export declare const SQUARE: ReadonlyArray<string>;
export declare const CIRCLE = "M0.5 0C0.78 0 1 0.22 1 0.5C1 0.78 0.78 1 0.5 1C0.22 1 0 0.78 0 0.5C0 0.22 0.22 0 0.5 0Z";
export declare const v: (a: ArrayLike<number> | undefined, i: number) => number;
/** A look's own marker or shape: `toString` names none. */
export declare const own: <T>(r: Readonly<Record<string, T>>, k: string) => T | undefined;
export declare const parse: (d: string) => ReadonlyArray<Geometry.SubPath>;
/** The point at `u` on the cubic whose four points start at index `i` of a flat chain. */
export declare const bezier: (p: ReadonlyArray<number>, i: number, u: number) => Pt;
/** A cubic chain's points sampled as a polyline. */
export declare const flatten: (p: ReadonlyArray<number>, steps?: number) => Array<number>;
/**
 * A shape's size round a text box (padding included) and the text's centre in unit coordinates: the largest box
 * (by area) centred there that the outline holds at every sampled row, kept off the stroked details along the
 * shape's edges. The text sits mid-way between the details; an outline that narrows to a point (a triangle) puts it
 * at the centroid's height instead, low in a triangle and high in a flipped one.
 */
export declare const sizeOf: (subs: ReadonlyArray<SubPath>) => {
    bx: number;
    by: number;
    cx: number;
    cy: number;
};
/** A path's tangent at its end (`end`) or start, as a unit vector pointing out of the line. */
export declare const tangent: (p: ReadonlyArray<number>, end: boolean) => Pt;
/** A point at fraction `t` along a cubic chain, by segment. */
export declare const along: (p: ReadonlyArray<number>, t: number) => Pt;
/** Whether a handle at (hx, hy) leaves (x, y) across (true), along (false), or neither clearly. */
export declare const across: (hx: number, hy: number, x: number, y: number) => boolean | undefined;
/**
 * A route restyled: straight segments between its joints, or right angles that leave and enter each joint the way
 * its handles do (a side port's line leaves across), else down the flow.
 */
export declare const restyle: (p: ArrayLike<number>, routes: string, tb: boolean) => Array<number>;
/** Moves a route's end (`end`) or start by `d` back along its tangent, its handle with it. */
export declare const shorten: (p: Array<number>, end: boolean, d: number) => void;
