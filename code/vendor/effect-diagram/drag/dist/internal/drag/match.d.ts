/**
 * The match: which state the pointer is matched to under the targets in force. Each combinator is read as Dragology
 * reads it: the nearest target (`closest`, sticky), a blend weighed by where the targets sit (`between`, hull and
 * Delaunay, a `vary` among them solved first), a background past a gap (`whenFar`, with hysteresis), an operator's own
 * pick (`custom`). Every target is a grabbed point, and is measured from where the pointer holds the grabbed point (the
 * pointer less the press's offset, `heldAt`), as `Drag.targetOf` answers. A pick is checked by the target before it is
 * first shown. Plain: `decide` mutates the memory only when it commits.
 */
import type * as Scene from "@effect-diagram/scene/Scene";
import { type Active, type Leaf, type Memory, type Shown } from "./memory.js";
type Point = Scene.Point;
/** How a match runs: whether it keeps what it finds (winners, checks, a vary's numbers), and under tremor. */
export interface DecideOptions {
    /** Keep winners, checks and a vary's numbers; a trial (adopting a target) changes nothing. */
    readonly commit: boolean;
    /** Hand tremor: what is shown keeps winning while it is still a pick, so tremor never changes the match. */
    readonly hold: boolean;
}
/** The leaf a match shows: its own, or a blend's heaviest where that is a leaf. */
export declare const activeLeaf: <M, A>(a: Active<M, A>) => Leaf<M, A> | undefined;
/** A match's id (the one shown unless given), after the keys of the starts a switch went through: `""` at the start. */
export declare const matchIdOf: <M, A>(m: Memory<M, A>, active?: Active<M, A>) => string;
/**
 * A leaf's gap as the match sees it now: its effective target plus what it still owes. A zone's is 0 where it holds the
 * pointer (what a box first known from its render still owes, as that render's target does), and past that the
 * distance to where its state draws the grabbed point, as a state there has: a zone also takes the pointer where its
 * move draws the part.
 */
export declare const gapOf: <M, A>(m: Memory<M, A>, leaf: Leaf<M, A>, p: Point) => number;
/**
 * Checks a state before it may be shown; a state that fails never wins. A state whose check gives back the start is
 * the start: drawn as the scene the drag started on, its target the grabbed point there.
 */
export declare const checked: <M, A>(m: Memory<M, A>, leaf: Leaf<M, A>) => boolean;
export declare const heaviestOf: <T>(list: ReadonlyArray<readonly [T, number]>) => (readonly [T, number]) | undefined;
/** Whether two matches show the same state: the same leaf, vary, or between's heaviest member. */
export declare const sameActive: <M, A>(a: Active<M, A>, b: Active<M, A>) => boolean;
/**
 * The state the pointer at `pointer` is matched to under the targets in force, every target measured from where it
 * holds the grabbed point (`heldAt`), and the modifiers over it.
 */
export declare const decide: <M, A>(m: Memory<M, A>, pointer: Point, options: DecideOptions) => Shown<M, A>;
export {};
