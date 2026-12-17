import * as Context from "effect/Context";
import * as Layer from "effect/Layer";
import { type FeelConfig, type VaryProblem } from "./dragTypes.js";
declare const Feel_base: Context.Reference<FeelConfig>;
/**
 * The feel a drag reads: Dragology's defaults unless a layer says otherwise (`layerFeel`).
 *
 * @stability unstable
 */
export declare class Feel extends /*#__PURE__*/ Feel_base {
}
/**
 * A feel of one's own, over the defaults.
 *
 * @stability unstable
 */
export declare const layerFeel: (override: Partial<FeelConfig>) => Layer.Layer<never>;
/** How a `vary` is solved: the numbers that put the grabbed point under the pointer, within the constraints. */
export interface VarySolverShape {
    readonly solve: (problem: VaryProblem) => ReadonlyArray<number>;
}
/** `q` within the constraints: as far towards it from `from` as they allow, then along each number in turn. */
export declare const within: (p: VaryProblem, from: ReadonlyArray<number>, q: ReadonlyArray<number>) => ReadonlyArray<number>;
/**
 * Levenberg-Marquardt in the dual 2×2 form, each step held within the constraints: the numbers it pushes against one
 * held (`heldStep`), then landed within them (`landing`).
 */
export declare const levenbergMarquardt: VarySolverShape;
/**
 * Constrained optimisation by linear approximations, derivative-free: a linear model of the residual read off a
 * simplex of `n + 1` points, a step on it within a trust radius `ρ` (in px), and `ρ` halved where the step fails.
 * Constraints are held as the default solve holds them. Not Powell's COBYLA yet (v2.1): the constraints are
 * projected onto, not modelled.
 */
export declare const cobyla: VarySolverShape;
declare const VarySolver_base: Context.ServiceClass<VarySolver, "~effect-diagram/drag/VarySolver", VarySolverShape>;
/**
 * How a `vary` is solved. Read optionally (`Effect.serviceOption`), once when a session starts: Levenberg-Marquardt
 * where no layer gives one, so `start` never asks for it (B4).
 */
export declare class VarySolver extends /*#__PURE__*/ VarySolver_base {
}
/** Damped least squares, the solve used where no layer gives one, said outright. */
export declare const layerLevenbergMarquardt: Layer.Layer<VarySolver>;
/** The derivative-free solve by linear approximations: p4's constrained solver, the real COBYLA being v2.1's. */
export declare const layerCobyla: Layer.Layer<VarySolver>;
export {};
