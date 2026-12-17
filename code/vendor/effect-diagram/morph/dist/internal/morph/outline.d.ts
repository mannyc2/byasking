/**
 * Outlines matched for a morph. Two contours are cut to as many cubic segments, each segment split exactly (de
 * Casteljau) in proportion to its length, so every corner of both shapes stays a corner; a closed contour is closed
 * explicitly, turned to the same winding as the one it meets (reversed when its signed area has the other sign, both
 * ways tried when one has none) and then cycled to the start that fits best; an open one is tried both ways round.
 * A line (an open contour whose ends are apart) met by a closed one is retraced, out to its end and back, a loop that
 * encloses nothing, its ends on the closed one's two corners nearest them and each way cut alike, so the line keeps
 * its extent and the outline grows from it; both then close, so a fade begun over that fade meets loops. Outlines of
 * different numbers of contours pair in order, a missing contour (a hole one shape lacks) a point at the centroid of
 * the one it meets, so it grows from nothing. Plain.
 */
import type * as Scene from "@effect-diagram/scene/Scene";
/** A contour of one shape against one of another: the points to move from and to, and whether the end closes. */
export interface Paired {
    readonly from: ReadonlyArray<number>;
    readonly to: ReadonlyArray<number>;
    readonly closed: boolean;
}
/** How many segments a closed morph is cut to at least, when the two shapes have different counts. */
export declare const SEGMENTS = 24;
/** How many cubic segments a flat point list holds (a start, then six numbers a segment). */
export declare const segmentsOf: (points: ReadonlyArray<number>) => number;
/** A closed contour's points with its closing segment written out: a straight one back to its start when it ends apart. */
export declare const closedExplicitly: (points: ReadonlyArray<number>) => ReadonlyArray<number>;
/** Twice the signed area of a contour's control polygon: its winding's sign (0 when it encloses nothing). */
export declare const signedArea: (points: ReadonlyArray<number>) => number;
/** A cubic chain run backwards: the same curve from its end to its start. */
export declare const reversed: (points: ReadonlyArray<number>) => ReadonlyArray<number>;
/** A closed chain started `k` segments on. */
export declare const rotated: (points: ReadonlyArray<number>, k: number) => ReadonlyArray<number>;
/** A chain cut into `total` segments, each segment split exactly into pieces by its length: no corner moves. */
export declare const subdivide: (p: ReadonlyArray<number>, total: number) => ReadonlyArray<number>;
/**
 * Whether closed contours of as many points already fit as written: `cb` winds as `ca` does and fits it best from
 * its own start, so blending them point by point turns nothing inside out. Open contours always do, but a line met by
 * a closed contour, which is retraced to fit it.
 */
export declare const fitsAsWritten: (ca: Scene.Contour, cb: Scene.Contour) => boolean;
/**
 * Two contours as chains of as many segments, `to` fitted to `from`. Contours of one count that both close or both
 * stay open keep their points; a line met by a closed contour is retraced (`retraced`), and the pair closes; otherwise
 * both are cut to the larger count, and to at least `SEGMENTS` (held to one a `resample` px of the longer) when either
 * closes. None when either has no segment.
 */
export declare const align: (ca: Scene.Contour, cb: Scene.Contour, resample?: number) => Paired | undefined;
/**
 * Any number of outlines brought to one shape of points, each fitted to the anchor's (index `anchor`): contour by
 * contour (`fitted`), a missing one a point at the anchor's (or the first present) contour's centroid. None when one
 * fails.
 */
export declare const alignMany: (outlines: ReadonlyArray<Scene.Outline>, anchor: number, resample?: number) => ReadonlyArray<Scene.Outline> | undefined;
/** Two outlines' contours paired in order, a missing one a point at its partner's centroid; none when one fails. */
export declare const pairOutlines: (oa: Scene.Outline, ob: Scene.Outline, resample?: number) => ReadonlyArray<Paired> | undefined;
