/**
 * The pointer's velocity, in screen px per ms: a least-squares fit of degree 2 over its last 20 samples within 100 ms,
 * its slope at the newest; a line through two; zero after a 40 ms rest. A move's coalesced points (the samples a host
 * merged into it) feed it before the move's own point, so a 60 Hz pointer with its coalesced 120 Hz points moves as a
 * 120 Hz one does. Plain: the ring is the actor's.
 */
import type * as Scene from "@effect-diagram/scene/Scene";
type Point = Scene.Point;
/** A point the pointer passed, in screen px, at `t` ms. */
export interface Sample {
    readonly at: Point;
    readonly t: number;
}
/** Adds a sample to the ring, newest last, and lets go of those the fit no longer reads. */
export declare const track: (ring: Array<Sample>, s: Sample) => void;
/** The pointer's velocity now, screen px per ms. */
export declare const velocityOf: (ring: ReadonlyArray<Sample>) => Point;
export {};
