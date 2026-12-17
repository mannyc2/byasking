import type * as Scene from "./sceneTypes.js";
type Mark = Scene.Mark;
type Point = Scene.Point;
type Box = Scene.Box;
/**
 * The indices of the marks whose boxes come within `pad` of a box, in the scene's order, with every mark whose box is
 * not a number; every mark when the box padded is not a number. None when `pad` is negative or not a number.
 */
export declare const candidates: (scene: Scene.Scene, b: Box, pad: number) => ReadonlyArray<number>;
export declare const around: (at: Point) => Box;
/**
 * The topmost mark of a part under a point, decorations skipped: shapes within `slop`, lines within `slop + 2`. A
 * point a clip hides (the mark's own, or a group's it sits in) is as far as the clip's edge.
 */
export declare const hit: (scene: Scene.Scene, at: Point, slop?: number) => Mark | undefined;
/** The marks within `radius` of a point, nearest first, each with its distance from the point. */
export declare const near: (scene: Scene.Scene, at: Point, radius: number) => {
    mark: Scene.Mark;
    distance: number;
}[];
export {};
