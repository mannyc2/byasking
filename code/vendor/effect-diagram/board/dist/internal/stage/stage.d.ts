import * as Effect from "effect/Effect";
import * as Scope from "effect/Scope";
import { type Options, type Stage } from "./stageTypes.js";
/** A stage for `options.state`, drawn from `options.scene` (an empty 0 × 0 scene unless given); its actor runs in the scope. */
export declare const make: <S, A, R, E>(options: Options<S, A, R, E>) => Effect.Effect<Stage<S, A>, E, Scope.Scope | R>;
