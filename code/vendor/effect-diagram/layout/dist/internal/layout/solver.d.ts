import * as Solver from "@effect-diagram/scene/Solver";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import type { EffectEngine, Engine, EngineInfo } from "./layoutTypes.js";
/** A parent cycle as the contract's `Cycle`: a group nests its members, so a cycle has no place to start. */
export declare const cycleError: (cycle: ReadonlyArray<string>) => Solver.LayoutError;
/** Each node's parent, where the request has a node of that id: a node whose parent is absent goes to the root. */
export declare const parentsOf: (request: Solver.LayoutRequest) => ReadonlyMap<string, string>;
/** The first node in request order that is its own ancestor, with the nodes of its cycle in parent order. */
export declare const parentCycle: (request: Solver.LayoutRequest) => Option.Option<ReadonlyArray<string>>;
/** Whether an engine waits (`EffectEngine`, its placement from `effect`) rather than runs in slices (`Engine`). */
export declare const isEffectEngine: (engine: Engine | EffectEngine) => engine is EffectEngine;
/**
 * What an engine supports, in the contract's terms: its own `capabilities` when it says them, else its `honors` (a
 * `Port` as the contract's `PortConstraint` too), and no seeding, reuse or determinism claimed.
 */
export declare const capabilitiesOf: (engine: EngineInfo) => Solver.Capabilities;
/**
 * What several solvers support together, honestly for whichever of them answers: the rules all honour, seeding,
 * reuse and determinism only when all have them, and a node ceiling when any has one (the smallest).
 */
export declare const meet: (all: ReadonlyArray<Solver.Capabilities>) => Solver.Capabilities;
/**
 * A solver over engines: a request goes to the engine its `kind` names, else to the first. It says what all of them
 * support together (`meet`); each placement says which of its own rules its engine missed.
 */
export declare const solverOf: (engines: ReadonlyArray<Engine | EffectEngine>) => Context.Service.Shape<typeof Solver.Solver>;
type Shape = Context.Service.Shape<typeof Solver.Solver>;
/** Marks a solver as the built-in engines in process. */
export declare const markBuiltins: (solver: Shape) => Shape;
/**
 * Whether a solver places as the built-in engines in process do (`markBuiltins`, kept by `singlePass` and `route`).
 * Without `request`, true only when every request goes to built-ins; with `request`, true whenever that request does.
 */
export declare const isBuiltins: (solver: Shape, request?: Solver.LayoutRequest) => boolean;
/** One route of `route`: requests `when` holds for go to the solver its `layer` builds. */
export interface Route<E, R> {
    readonly when: (request: Solver.LayoutRequest) => boolean;
    readonly layer: Layer.Layer<Solver.Solver, E, R>;
}
/**
 * Input routing: each route's layer built once, and every request sent to exactly one solver, the first route whose
 * `when` holds, else `otherwise`. Together they support what all of them do (`meet`).
 */
export declare const route: <E1, R1, E2, R2>(routes: ReadonlyArray<Route<E1, R1>>, otherwise: Layer.Layer<Solver.Solver, E2, R2>) => Layer.Layer<Solver.Solver, E1 | E2, R1 | R2>;
/**
 * The solver a layer builds, run at most once per distinct request: equal requests (`Equal.equals`, structural on
 * plain data), concurrent or later, share one solve (an `effect/Cache` of up to `capacity` placements).
 */
export declare const singlePass: <E, R>(layer: Layer.Layer<Solver.Solver, E, R>, capacity?: number) => Layer.Layer<Solver.Solver, E, R>;
/** How `solveAll` runs: how many distinct requests at once, and how many a batch gathers. */
export interface SolveAllOptions {
    /** Distinct requests in flight at once (default `"unbounded"`). */
    readonly concurrency?: number | "unbounded" | undefined;
    /** At most this many solves to a batch (`RequestResolver.batchN`); absent, one batch of all in flight. */
    readonly batch?: number | undefined;
}
/**
 * Solves many requests with the solver in context: the distinct ones (`Equal.equals`) concurrently, each once, gathered by a request
 * resolver into batches of at most `batch` whose solves run side by side, every request answered in order.
 */
export declare const solveAll: (requests: ReadonlyArray<Solver.LayoutRequest>, options?: SolveAllOptions) => Effect.Effect<ReadonlyArray<Solver.Placed>, Solver.LayoutError, Solver.Solver>;
export {};
