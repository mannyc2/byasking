import type * as Scene from "./sceneTypes.js";
type Box = Scene.Box;
type Point = Scene.Point;
/** The indices of the marks whose boxes meet a box (edges touching count), in the scene's order. */
export declare const searchIndices: (scene: Scene.Scene, box: Box) => Array<number>;
/** The indices of the marks whose boxes are not numbers: no box finds them, so a query that must not miss adds them. */
export declare const looseIndices: (scene: Scene.Scene) => ReadonlyArray<number>;
/**
 * The indices of up to `k` marks nearest a point by their boxes (0 inside one), those `keep` passes, nearest first and,
 * at the same distance, in the scene's order.
 */
export declare const nearestIndices: (scene: Scene.Scene, at: Point, k: number, keep?: (index: number) => boolean) => Array<number>;
export {};
