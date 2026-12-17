/**
 * Plain axis-aligned boxes (`x`, `y`, `width`, `height`): finite or not, the box round flat points and round boxes,
 * grown, tested for overlap, and their centre and named spots. No Effect and no Schema: these run in hot loops.
 */
import type * as Scene from "../scene/sceneTypes.js";
type Box = Scene.Box;
type Point = Scene.Point;
/** Whether every number of a box is finite. */
export declare const isFiniteBox: (b: Box) => boolean;
/** The box round a flat list of points (`x0, y0, x1, y1, …`); none for no points. */
export declare const boxOfFlat: (p: ArrayLike<number>) => Box | undefined;
/** The box round some boxes, those with a number that is not finite left out; none when none is left. */
export declare const union: (boxes: Iterable<Box>) => Box | undefined;
/** A box grown by `by` on every side (shrunk when negative). */
export declare const inflate: (b: Box, by: number) => Box;
/** Whether two boxes overlap by more than `slack` (touching edges do not, at 0; a negative slack lets them be apart). */
export declare const overlaps: (a: Box, b: Box, slack?: number) => boolean;
/** A box's centre. */
export declare const center: (b: Box) => Point;
/** The point at shares `(u, v)` of a box: `[0, 0]` its top left, `[1, 1]` its bottom right. */
export declare const spot: (b: Box, u: number, v: number) => Point;
export {};
