import * as Option from "effect/Option";
import type * as Scene from "./sceneTypes.js";
type Mark = Scene.Mark;
type Point = Scene.Point;
/** How a ray is cast at a mark: which crossing, from where, to the line or past its stroke, and how far back. */
export interface TraceOptions {
    /** The crossing farthest along the ray (`"outermost"`, the default) or the nearest (`"first"`). */
    readonly hit?: "outermost" | "first" | undefined;
    /**
     * Where the ray starts: the centre of the mark's own box (`"anchor"`, the default), the point inside it farthest from
     * its edges (`"polylabel"`, for a concave shape), or a point in the space the mark is drawn in.
     */
    readonly origin?: "anchor" | "polylabel" | Point | undefined;
    /**
     * Where the ray stops: on the outline's centre line (`"path"`, the default) or past the stroke's outer edge
     * (`"outer"`: half the stroke's width over the cosine of the angle the ray meets the outline at, no more than 4 times
     * it, as a mitre is).
     */
    readonly stroke?: "path" | "outer" | undefined;
    /** How much farther along the ray to stop, in px of the space the mark is drawn in: room for an arrowhead. */
    readonly setback?: number | undefined;
}
/**
 * Where a ray from inside a mark, along `direction`, meets its outline where it is drawn (its transform and pose
 * applied); the outermost crossing unless `options.hit` asks for the first. With no crossing, where the ray leaves
 * the outline's box. A mark its map flattens to a line or a point is traced there (`flattened`). None when the
 * direction is 0 or not a number, the mark's map is not a number, its outline has no box, or the ray misses even that.
 */
export declare const trace: (self: Mark, direction: Point, options?: TraceOptions) => Option.Option<Point>;
export {};
