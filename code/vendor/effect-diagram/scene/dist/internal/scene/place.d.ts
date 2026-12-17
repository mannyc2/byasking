import * as Option from "effect/Option";
import type { Defs, Matrix, Placement, Point, Scene } from "./sceneTypes.js";
/** Where a guest goes in its host: the map from its space into the host's, and how opaque it is drawn. */
export interface PlaceOptions {
    /** The guest's id in the host: its marks' group, and what a later place under it replaces. */
    readonly id: string;
    /** The map from the guest's space into the host's (none unless given). */
    readonly transform?: Matrix | undefined;
    /** How much of the guest shows, 0 to 1 (1 unless given), composited once for all of it. */
    readonly opacity?: number | undefined;
}
/**
 * Two sets of defs as one: each family (`fills`, `effects`) merged by name, the second's def of a name replacing
 * the first's, and a family neither has left out. Associative, and `{}` changes nothing on either side.
 */
export declare const combineDefs: (first: Defs, second: Defs) => Defs;
/** The host with the guest placed in it; a guest placed before under the same id is replaced. */
export declare const place: (host: Scene, guest: Scene, placement: PlaceOptions) => Scene;
/** Where a guest goes: its point `by` (its origin unless named, or one it lacks) at `at`, turned and scaled about it. */
export interface PlacementOptions {
    readonly at: Placement;
    readonly by?: string | undefined;
}
/**
 * Where a drawing's origin goes so that its point `by` lands at `at`, turned `at.rotate` degrees and scaled `at.scale`
 * about that point: the placement `toSpace` and `fromSpace` read, and `matrixOf` makes a map of.
 */
export declare const placementOf: (drawing: Scene, options: PlacementOptions) => Placement;
/** A placement as a map: scaled, then turned about the origin, then moved to its `x`, `y`. */
export declare const matrixOf: (placement: Placement) => Matrix;
/** What can be stood on: a span from one point to another, its height read along it. */
export interface Spanning {
    /** Where the span starts. */
    readonly from: Point;
    /** Where the span ends. */
    readonly to: Point;
}
/**
 * The floor under a point: of the surfaces whose span covers its `x`, the nearest whose height there is at or below
 * `y − slop` (`slop` 1 px unless given), with that height as `y`. None when nothing is under it.
 */
export declare const surfaceUnder: <S extends Spanning>(surfaces: ReadonlyArray<S>, point: Point, options?: {
    readonly slop?: number | undefined;
}) => Option.Option<S & {
    readonly y: number;
}>;
