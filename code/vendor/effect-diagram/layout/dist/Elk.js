import * as SolverModule from "@effect-diagram/scene/Solver";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as ExecutionPlan from "effect/ExecutionPlan";
import * as Layer from "effect/Layer";
import * as Impl from "./internal/layout/elk.js";
import * as Layout from "./Layout.js";
/** The ELK a solver lays out with. */
export class Elk extends /*#__PURE__*/ Context.Service()("effect-diagram/Elk/Elk") {
}
/**
 * A worker-backed ELK the host makes: `connect` returns an `Api` (say `new ELK({ workerUrl })` from
 * `elkjs/lib/elk-api.js`) and ends it when its scope closes.
 */
export class ElkWorker extends /*#__PURE__*/ Context.Service()("effect-diagram/Elk/ElkWorker") {
}
/** What ELK supports in the solver contract's terms: `PortConstraint` exactly, and seeding from `previous`. */
export const capabilities = Impl.capabilities;
/** elkjs's bundled build, in process: loaded when the layer is built, its failure a `LayoutError`. */
export const layerBundled = /*#__PURE__*/ Layer.effect(Elk, 
/*#__PURE__*/ Effect.tryPromise({
    try: () => import("elkjs/lib/elk.bundled.js"),
    catch: (e) => new SolverModule.LayoutError({
        reason: "SolverFailed",
        node: "elk",
        dimensions: [],
        owners: [],
        detail: `elkjs did not load: ${String(e)}`
    })
}).pipe(/*#__PURE__*/ Effect.map((module) => new module.default())));
/** The worker-backed ELK the host's `ElkWorker` connects, ended with the layer's scope. */
export const layerWorker = /*#__PURE__*/ Layer.effect(Elk, 
/*#__PURE__*/ Effect.flatMap(ElkWorker, (worker) => worker.connect));
/** The solver contract kept by the ELK in context: every request laid out by ELK, its failure a `LayoutError`. */
export const layerSolver = /*#__PURE__*/ Layer.effect(SolverModule.Solver, 
/*#__PURE__*/ Effect.map(Elk, (api) => SolverModule.Solver.of(Impl.solverOf(api))));
/** ELK in process as the solver. */
export const layerElk = /*#__PURE__*/ Layer.provide(layerSolver, layerBundled);
/** ELK behind the host's worker as the solver. */
export const layerElkWorker = /*#__PURE__*/ Layer.provide(layerSolver, layerWorker);
/** ELK in process if it loads, else the built-in engines: never fails to build. */
export const layerElkOrBuiltin = /*#__PURE__*/ layerElk.pipe(
/*#__PURE__*/ Layer.catchCause(() => Layout.layerBuiltins));
/**
 * Per run (`Effect.withExecutionPlan`): ELK in process, tried twice, then the built-in engines. Each attempt builds
 * its step's layer; elkjs's module loads once and stays cached, so a retry costs a new `ELK`, not a new load.
 * Unstable as `effect/ExecutionPlan` is.
 *
 * @stability unstable
 */
export const planElkThenBuiltin = /*#__PURE__*/ ExecutionPlan.make({ provide: layerElk, attempts: 2 }, { provide: Layout.layerBuiltins });
