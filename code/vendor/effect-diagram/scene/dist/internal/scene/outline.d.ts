import type * as Scene from "./sceneTypes.js";
type Mark = Scene.Mark;
type Point = Scene.Point;
type Box = Scene.Box;
type Outline = Scene.Outline;
type Matrix = Scene.Matrix;
export declare const ID: Matrix;
export declare const rad: (deg: number) => number;
export declare const times: (p: Matrix, q: Matrix) => Matrix;
export declare const apply: (t: Matrix | undefined, x: number, y: number) => Point;
/** The box around a flat list of points; NaN when there are none or one is not a number. */
export declare const boxOf: (p: ReadonlyArray<number>) => Box;
export declare const finite: (b: Box) => boolean;
export declare const cornersOf: (boxes: ReadonlyArray<Box>) => Array<number>;
/** Appends a straight segment as a cubic, its handles at the thirds. */
export declare const line: (out: Array<number>, x: number, y: number) => void;
/** An outline of the contours given, their insides by `fillRule` ("nonzero" unless given). */
export declare const cubicOutline: (contours: ReadonlyArray<Scene.Contour>, fillRule?: "nonzero" | "evenodd") => Outline;
/** An outline of one contour. */
export declare const one: (points: ReadonlyArray<number>, closed: boolean) => Outline;
/**
 * An outline through points, each two joined by a straight segment; closed when asked, its last point joined back to
 * its first as every closed contour is (no segment is added for it).
 */
export declare const polyline: (points: ReadonlyArray<Point>, options?: {
    readonly closed?: boolean | undefined;
}) => Outline;
/** Whether an outline only draws lines: no contour closes. A line's hit and lint go by its stroke, not its inside. */
export declare const isOpen: (o: Outline) => boolean;
/** Every contour's points, one after the other: for the box around an outline's control points. */
export declare const allPoints: (o: Outline) => ReadonlyArray<number>;
/** The outline with each contour's points mapped in pairs. */
export declare const mapPoints: (o: Outline, f: (x: number, y: number) => Point) => Outline;
/** The outline with every contour closed: a clip's shape. */
export declare const closedAll: (o: Outline) => Outline;
/** A point and the derivative on segment `seg` of flat cubic points at `t`. */
export declare const cubic: (p: ReadonlyArray<number>, seg: number, t: number) => {
    x: number;
    y: number;
    dx: number;
    dy: number;
};
export declare const segmentsOf: (c: Scene.Contour) => number;
/** A clip as an outline, in the space of what it cuts. */
export declare const clipOutline: (c: Scene.ClipShape) => Outline;
/**
 * Any mark as an outline, each contour cut to at least `segments` cubic segments, for morphing; rectangles keep their
 * round corners.
 */
export declare const outline: (mark: Mark, segments?: number) => Outline;
/** A contour flattened: its polyline, and whether it closes back to its start. */
export interface Ring {
    readonly points: ReadonlyArray<number>;
    readonly closed: boolean;
}
/** An outline as polylines, a ring per contour, through a map when given. */
export declare const flatten: (o: Outline, t?: Matrix, fine?: (cubic: ReadonlyArray<number>) => boolean) => Array<Ring>;
/** Every ring's points, one after the other: for the box around them. */
export declare const ringPoints: (rings: ReadonlyArray<Ring>) => ReadonlyArray<number>;
/** An outline flattened where it is drawn: its rings, its fill rule, whether any ring closes, and its box. */
export interface Flat {
    readonly rings: ReadonlyArray<Ring>;
    readonly fillRule: "nonzero" | "evenodd";
    readonly closed: boolean;
    readonly box: Box;
}
/** An outline as polylines through a map, with its box. */
export declare const flatOf: (o: Outline, t: Matrix | undefined) => Flat;
export declare const flat: (mark: Mark) => Flat;
/** A mark's clip where it is drawn, through its map; none when it is not cut. Kept per mark. */
export declare const clipFlat: (m: Mark) => Flat | undefined;
/** Where two boxes meet: a box with no width or no height where they do not. */
export declare const meet: (a: Box, b: Box) => Box;
/** The box of what a mark draws: its shape's, where its clip cuts it. */
export declare const boxed: (m: Mark) => Box;
export declare const bounds: (marks: ReadonlyArray<Mark>) => Box;
/**
 * Whether a point is inside the closed rings, by the fill rule: a winding number that is not 0 for "nonzero", an odd
 * count of crossings for "evenodd". An open ring holds nothing. For one ring that does not cross itself the two agree.
 */
export declare const inside: (rings: ReadonlyArray<Ring>, fillRule: "nonzero" | "evenodd", x: number, y: number) => boolean;
/**
 * The distance from a point to a mark's outline as drawn; 0 inside a closed shape, unless `edge` asks for its edge's.
 * A cut mark's is the farther of its outline's and its clip's: a point its clip hides is as far as the clip's edge.
 */
export declare const distance: (mark: Mark, at: Point, edge?: boolean) => number;
/** The distance from a point to polylines; 0 inside closed ones, unless `edge` asks for their edges'. */
export declare const flatDistance: (f: Flat, at: Point, edge: boolean) => number;
/** Where a line attaches to a mark, on a side or toward a point: the outline's nearest crossing of the ray. */
export declare const anchor: (mark: Mark, toward: Point | "top" | "right" | "bottom" | "left") => Point;
/** A contour's points, a straight segment back to its start added when it closes away from it. */
export declare const closedPoints: (c: Scene.Contour) => ReadonlyArray<number>;
/** An outline's arc length: its contours' lengths added. */
export declare const length: (o: Outline) => number;
/** A point along an outline's arc. */
export interface Along {
    readonly point: Point;
    readonly tangent: Point;
    readonly angle: number;
}
/**
 * A point along an outline by arc length, with the unit tangent and its angle in degrees. The contours are walked one
 * after the other, as they are listed.
 */
export declare const pointAt: (o: Outline, where: {
    readonly distance: number;
} | {
    readonly share: number;
}) => Along;
/**
 * The stretch of an outline between two shares of its length, a contour per piece; a contour wholly inside the stretch
 * stays closed if it was.
 */
export declare const trim: (o: Outline, from: number, to: number) => Outline;
export declare const compose: (outer: Scene.Placement, inner: Scene.Placement) => Scene.Placement;
export declare function toSpace(placement: Scene.Placement, point: Point): Point;
export declare function toSpace(placement: Scene.Placement, outline: Outline): Outline;
export declare const fromSpace: (placement: Scene.Placement, point: Point) => Point;
/** A mark moved by dx, dy: through its transform when it has one, else its geometry. */
export declare const move: (m: Mark, dx: number, dy: number) => Mark;
export {};
