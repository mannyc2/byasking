/**
 * Solver: the contract a layout solver keeps, in the scene package so that a visual can ask for a layout without the
 * scene depending on the layout package (the layout package implements it; the scene never imports layout).
 *
 * A solver says honestly what it does (`Capabilities`): the rules it respects, whether it seeds from a previous
 * placement, whether it reuses work across small edits, whether it is deterministic, and how many nodes it takes. It
 * is handed a normalized problem (`LayoutRequest`: measured nodes, edges, rules) and gives back placed boxes, routed
 * edges, the content size and the rules it could not honour (`Placed`), or a typed `LayoutError` that names the node,
 * the dimensions and the relations involved.
 *
 * The service is swappable in a few lines of `Layer` (PAT-20): a router picks one by input, `Layer.catchCause` falls
 * back at build time, and an `ExecutionPlan` retries at call time.
 *
 * @since 1.0.0
 */
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
/** Typed failure emitted by `Visual.prepare` or any `Solver` implementation. */
export class LayoutError extends /*#__PURE__*/ Schema.TaggedError()("LayoutError", {
    /** Machine-readable failure reason. */
    reason: /*#__PURE__*/ Schema.Literals(["Overconstrained", "Cycle", "Unresolved", "NotConverged", "SolverFailed"]),
    /** Primary node or ref id where the failure was detected. */
    node: Schema.String,
    /** Dimensions involved (e.g. `["centerX"]`, `["left", "width"]`). */
    dimensions: /*#__PURE__*/ Schema.Array(Schema.String),
    /** Relation ids claiming the same dimension (`Overconstrained`) or forming a cycle (`Cycle`). */
    owners: /*#__PURE__*/ Schema.Array(Schema.String),
    /** Optional human- and agent-readable diagnostic detail. */
    detail: /*#__PURE__*/ Schema.optionalKey(Schema.String)
}) {
}
/** Whether a value is a `LayoutError`. */
export const isLayoutError = /*#__PURE__*/ Schema.is(LayoutError);
// ── 6. Service and module accessor ──────────────────────────────────────────
/** Swappable layout solver contract (PAT-20), in Layer 0 so that `scene` and `layout` stay acyclic. */
export class Solver extends /*#__PURE__*/ Context.Service()("~effect-diagram/scene/Solver") {
}
/** Invokes the `Solver` in context (API-06). */
export const solve = /*#__PURE__*/ Effect.fn("effect-diagram/Solver/solve")(function* (request) {
    const solver = yield* Solver;
    return yield* solver.solve(request);
});
