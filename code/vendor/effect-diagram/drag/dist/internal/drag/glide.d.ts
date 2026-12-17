/**
 * The pointer pays for every change. A move past the jitter pays its travel, a third of the admission at most a
 * sample, so a flick never lands a render whole; a sample within the jitter of where the pointer last moved is hand
 * tremor, which pays by time (the admission over `admitMs`) and never changes the match, nor makes the first, so a
 * press held still shows the start; time the pointer rests through with no sample at all pays so too (`restTill`). A
 * landed target glides from its guess by what is paid, a blend's new state fades in by it, so does a render landed
 * under the pointer over the scene that was on screen, a vary's held part goes by it to where its numbers put it off
 * the pointer (`glideHeld`), and a target whose adoption would change nothing shown is adopted at once. Plain.
 */
import type * as Scene from "@effect-diagram/scene/Scene";
import { type Leaf, type Memory, type Shown, type VaryMemory } from "./memory.js";
type Point = Scene.Point;
/**
 * Every gliding target moves toward its render by `d`, every penalty is paid down by it, every fade grows by it, and a
 * held part an edit moved, once the pointer has moved, goes home by it.
 */
export declare const glide: <M, A>(m: Memory<M, A>, d: number) => void;
/**
 * Where the numbers a vary shows put the held part's grabbed point, where that is off the pointer: the point the
 * pointer holds (`heldAt`) less how far the last solve left it from there (`VaryMemory.miss`). None within the reach.
 */
export declare const missedAt: <M, A>(m: Memory<M, A>, v: VaryMemory<A>) => Point | undefined;
/**
 * The held part of the vary shown goes `d` toward where the numbers put it (`missedAt`), or the pointer within the
 * reach, from where it is drawn (`VaryMemory.drawn`), or from `from` where the frame before drew it on the pointer;
 * drawn on the pointer again once there within the reach. Any other vary's let go: drawn afresh when next shown.
 */
export declare const glideHeld: <M, A>(m: Memory<M, A>, d: number, from?: Point) => void;
/**
 * Whether the held part of the vary shown is still on its way to where it goes (`glideHeld`), or the numbers it shows
 * to those its solve is in (`restVary`).
 */
export declare const heldGlides: <M, A>(m: Memory<M, A>) => boolean;
/**
 * The pointer rested till `t` (ms, the drag's time) with no sample: paid as tremor pays, by time, and nothing else
 * moves. What the actor's timer pays while a fade is under way, or a held part glides, and no sample comes.
 */
export declare const restTill: <M, A>(m: Memory<M, A>, t: number) => void;
/** Whether a floating part snaps to its place in the state shown: its grabbed point, where held, within the radius. */
export declare const snappedOf: <M, A>(m: Memory<M, A>, s: Shown<M, A>) => boolean;
/**
 * Takes a landed target at once when the match at the pointer stays as it is (the same state shown, the same
 * backgrounds on, snapped or not), so nothing shown moves; otherwise it keeps gliding at the pointer's pace. A blend's
 * targets only glide. The trial runs without tremor's hold: a target is adopted only where the plain match keeps it.
 */
export declare const adopt: <M, A>(m: Memory<M, A>, leaf: Leaf<M, A>) => void;
/** Targets still gliding are adopted the moment adopting them no longer changes the match: nearest first, a few. */
export declare const adoptPending: <M, A>(m: Memory<M, A>) => void;
/**
 * A pointer sample at `p` (the scene's space) at `t` ms: tremor within the jitter of where the pointer last moved,
 * else a move. Either way the match runs at `p`, once, but for tremor before any match: no tremor sample makes the
 * first, so a press held still matches nothing (drag-semantics 1). Under tremor nothing shown gives way, nor does it
 * give way back to what it changed from within the stickiness of where it changed, whichever combinator changed it
 * (law 3: a trial match finds the way back first). A vary's held part then goes as far as the sample pays toward
 * where the numbers it matched put it (`glideHeld`), and the numbers it shows as far as the rest pays
 * (`VaryMemory.rest`: tremor's time, but on a walk). Plain, O(states).
 */
export declare const step: <M, A>(m: Memory<M, A>, p: Point, t: number) => void;
export {};
