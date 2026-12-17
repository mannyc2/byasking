import * as Effect from "effect/Effect";
import type * as Scope from "effect/Scope";
import type { Session, StartOptions, Target } from "./dragTypes.js";
import { type Kernel } from "./kernel.js";
import { type Check } from "./memory.js";
/** A drag engine: what `Drag.start` is, over some kernel. */
export type Engine = <S, A, R, E>(target: Target<S, A, R, E>, options: StartOptions<S, A>) => Effect.Effect<Session<S, A>, never, Scope.Scope | R>;
/**
 * The check a state passes before it is shown: the target's own `apply`. An `apply` that throws refuses the state,
 * its defect kept in `thrown` for the actor to log: a page's defect is never swallowed.
 */
export declare const checkOf: <S, A, R, E>(target: Target<S, A, R, E>, thrown: Array<unknown>) => Check<S, A>;
/** The engine over a kernel: `start` is `makeEngine(defaultKernel)`. */
export declare const makeEngine: (kernel: Kernel) => Engine;
/** The drag engine every caller gets. */
export declare const start: Engine;
