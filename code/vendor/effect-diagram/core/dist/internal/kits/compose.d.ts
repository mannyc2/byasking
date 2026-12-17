/**
 * A kit's drawing compiled through the public `Visual`: each part a node, its marks one bulk leaf (`Visual.marks`),
 * the nodes on a canvas in drawing order, and `Visual.compileSync` placing them. A part a layout placed (a track
 * solver's box for a column or a lifeline) is a node at that box, its marks in its own coordinates; a part the type
 * placed itself (a chart's scales) is a node at the origin as far as its marks reach, as is the frame (no part).
 *
 * The marks come back where they were drawn and in the same order (consecutive marks of one part are one leaf, so the
 * order across parts holds), so the scene is the one the kit drew; what changes is that every mark reaches it through
 * a node `Visual` placed. `placedShare` says how many were placed by a layout's box rather than by their own bounds.
 *
 * @since 1.0.0
 */
import type * as Look from "@effect-diagram/scene/Look";
import * as Scene from "@effect-diagram/scene/Scene";
import * as Visual from "@effect-diagram/scene/Visual";
import type * as Text from "@effect-diagram/text/Text";
/** How a kit's drawing lays out: the box of a part its layout placed (a solver's), none for the rest. */
export type Boxes = (part: string) => Scene.Box | undefined;
/**
 * A drawing as a visual: a node per run of each part's marks on a canvas in drawing order, at the part's box where a
 * layout placed it, else at the origin as far as its marks reach (the type placed them itself, in its own coordinates).
 */
export declare const visualOf: (type: string, marks: ReadonlyArray<Scene.Mark>, boxes?: Boxes) => Visual.Visual<"sync">;
/**
 * The marks a kit drew, compiled through the public `Visual` (`visualOf`, then `Visual.compileSync` with the look and
 * the measure): where they were drawn, in the same order.
 */
export declare const compose: (type: string, marks: ReadonlyArray<Scene.Mark>, env: {
    readonly look: Look.Look;
    readonly measure: Text.Measure;
}, boxes?: Boxes) => ReadonlyArray<Scene.Mark>;
/** Of a drawing's marks, how many a layout's box placed (the type's solver), and how many in all. */
export declare const placedShare: (marks: ReadonlyArray<Scene.Mark>, boxes?: Boxes) => {
    readonly placed: number;
    readonly all: number;
};
