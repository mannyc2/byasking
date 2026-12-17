import * as Effect from "effect/Effect";
import type * as Drag from "../../../Drag.js";
import { type Ctx } from "./context.js";
import type { Failure } from "./drive.js";
import type { Driver } from "./driver.js";
import { type Case, type Law, type Result } from "./types.js";
/** One law on one pressed part at one zoom: done, or a failure. */
export interface LawRun {
    <S, A, R, E>(ctx: Ctx<S, A, R, E>): Effect.Effect<void, Failure, R>;
}
/** Every law, by name. */
export declare const table: Readonly<Record<Law, LawRun>>;
/** Which laws to run, and at which zooms. */
export interface Options {
    readonly laws?: ReadonlyArray<Law> | undefined;
    readonly zoomLevels?: ReadonlyArray<number> | undefined;
}
/** The suite over an engine: `feel`'s shape, with the engine (and the seed) given. */
export declare const feelWith: (driver: Driver, seed?: number) => <S, A, R, E>(target: Drag.Target<S, A, R, E>, cases: ReadonlyArray<Case<S>>, options?: Options) => Effect.Effect<ReadonlyArray<Result>, never, R>;
