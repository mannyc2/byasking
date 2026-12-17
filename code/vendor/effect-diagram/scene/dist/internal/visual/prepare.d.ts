/**
 * Stage 1 run whole: a layout pass over the visual, the root scope settled, ids given, links resolved and routed at
 * rest; the prepared visual made from it, with its scene at rest. A pass is pure and synchronous; an async custom
 * layout's solve makes it ask (`Solves.pending`), and the Effect driver answers and runs the pass again.
 */
import type * as Text from "@effect-diagram/text/Text";
import * as Result from "effect/Result";
import type { LayoutError } from "../../Solver.js";
import type * as Look from "../look/lookTypes.js";
import type * as Scene from "../scene/sceneTypes.js";
import * as Cache from "./cache.js";
import * as Emit from "./emit.js";
import { type Env } from "./laid.js";
import { type Solve, type Solves } from "./layout.js";
import type * as N from "./node.js";
import * as Names from "./refs.js";
import { type CompileOptions, type PreparedVisual } from "./visualTypes.js";
/** A prepared visual as this package keeps it. */
export interface Prepared extends PreparedVisual, Emit.Prepared {
    readonly cache: Cache.Store;
    readonly index: Names.Index;
}
/** Whether a value is a prepared visual. */
export declare const isPrepared: (u: unknown) => u is Prepared;
/** One Stage-1 pass: the prepared visual, or `undefined` when an async solve it needs has no answer yet. */
export declare const pass: (node: N.Node, options: CompileOptions | undefined, env: Env, metrics: unknown, solves: Solves) => Prepared | undefined;
export type { Solve };
/** Stage 1 still asking for async solves after every pass it may run. */
export declare const stillAsking: (node: N.Node) => LayoutError;
/** How far a scene reaches from the centre of its size along a unit direction, by its marks' boxes. */
export declare const envelopeOf: (scene: Scene.Scene, size: {
    readonly width: number;
    readonly height: number;
}, ux: number, uy: number) => number;
/** The async solves a pass asked for, taken off the list. */
export declare const asked: (solves: Solves) => ReadonlyArray<Solve>;
/** A pass run where a `LayoutError` it fails with is a failure; anything else it throws is a defect. */
export declare const attempt: <A>(f: () => A) => Result.Result<A, LayoutError>;
/** Stage 1 run with no Effect: an async custom layout fails it with `SolverFailed`. */
export declare const prepareSync: (node: N.Node, options: CompileOptions | undefined, env: Env, metrics: unknown) => Result.Result<Prepared, LayoutError>;
/** The most passes Stage 1 runs to answer async custom layouts nested in each other. */
export declare const PASSES = 64;
/** The fonts a visual measures with: its texts', and the label step frames are labelled in. */
export declare const fontsOf: (node: N.Node, look: Look.Look) => ReadonlyArray<Text.Font>;
