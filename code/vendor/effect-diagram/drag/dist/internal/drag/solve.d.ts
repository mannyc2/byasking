/**
 * A `vary`'s solve: where its grabbed point sits at some numbers, from its guess or from the slope read off landed
 * renders, and the numbers that put it under the pointer (the `VarySolver`'s, within the constraints, then the
 * target's check). Plain.
 */
import type * as Scene from "@effect-diagram/scene/Scene";
import type { VaryProblem } from "./dragTypes.js";
import { type Memory, type VaryMemory } from "./memory.js";
import { type Params } from "./nodes.js";
import type { VarySolverShape } from "./services.js";
type Point = Scene.Point;
/** Where a vary's grabbed point sits at some numbers, as far as is known without drawing them. */
export declare const predict: <A>(v: VaryMemory<A>, q: Params) => Point | undefined;
/**
 * Two of a vary's numbers no solve tells apart: they put the grabbed point within a ten-thousandth of a px of each
 * other, each number weighed by its px per unit as a solve weighs it. A solve converges to a millionth of a px
 * (services.ts), so two to the same point answer numbers that near, seldom the same.
 */
export declare const sameNumbers: <A>(v: VaryMemory<A>, a: Params, b: Params) => boolean;
/**
 * A vary's solve as the solver reads it, from `from` (its numbers unless given): the grabbed point's miss from `p` at
 * some numbers, and the constraints.
 */
export declare const problemOf: <A>(v: VaryMemory<A>, p: Point, from?: Params) => VaryProblem | undefined;
/**
 * The numbers that put the grabbed point under `p`: the solver's (`Drag.VarySolver`), within the constraints, from
 * `from` (the vary's numbers unless given).
 */
export declare const solve: <A>(v: VaryMemory<A>, p: Point, solver: VarySolverShape, from?: Params) => Params;
/**
 * A vary with no constraint of its own is kept to what the check accepts, as a discrete state is: a solve whose state
 * fails it (a slice's value below 0, its Schema's floor) keeps the numbers it had (`from`, its own unless given), so a
 * drop is always one it accepts.
 */
export declare const kept: <M, A>(m: Memory<M, A>, v: VaryMemory<A>, q: Params, from?: Params) => Params;
/**
 * The numbers a vary shows on their way to `aim`, `allowed` px of the grabbed point's way on from those it shows
 * (`paced`), kept to what the check accepts; the numbers shown where they move it less than a ten-thousandth of a px.
 */
export declare const paceTo: <M, A>(m: Memory<M, A>, v: VaryMemory<A>, aim: Params, allowed: number) => Params;
/**
 * Shows the numbers `q` on their way to `aim` (none where they are there), the pointer holding the grabbed point at
 * `p`: new numbers asked of a render, the first excepted, which calibrates the guess and is not displaced by them; and
 * how far they leave the grabbed point from `p` (`VaryMemory.miss`).
 */
export declare const showNumbers: <A>(v: VaryMemory<A>, q: Params, aim: Params | undefined, p: Point) => void;
/**
 * A vary's numbers solved for `p`, and those it shows. The solve goes on from the numbers it is in (`VaryMemory.aim`,
 * else those shown); at a switch's first solve, where the vary was not shown at the last sample, from the numbers
 * nearest the pointer too where it leaves the grabbed point off it, the nearer of the two shown at once. Shown before,
 * the numbers shown go toward the solve's as far as the pointer pays since (`paceTo`): twice its move, as law 5 lets
 * the state shown move a vary's marks, taken to move with its grabbed point (view.ts `leverageOf`), and what its rest
 * pays by time (`VaryMemory.rest`), as law 2 lets a mark move at rest; so a move that ends the minimum of the miss the
 * solve was in sends them gliding to another, and a pointer stopped on the way lets them go on there. New numbers, in
 * whatever array a solver answers them (one may copy them), only where they put the grabbed point a ten-thousandth of
 * a px or more from the numbers before (`sameNumbers`).
 */
export declare const solveShown: <M, A>(m: Memory<M, A>, v: VaryMemory<A>, p: Point) => {
    readonly q: Params;
    readonly aim: Params | undefined;
};
export {};
