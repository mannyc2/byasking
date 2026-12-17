import type * as Problem from "@effect-diagram/doc/Problem";
import * as Solver from "@effect-diagram/scene/Solver";
import type * as Visual from "@effect-diagram/scene/Visual";
import type * as Combiner from "effect/Combiner";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Reducer from "effect/Reducer";
import type { EffectEngine, Engine, EngineInfo, Graph, Placed, RunOptions, Settings, Spacing, Tag, Targets } from "./internal/layout/layoutTypes.js";
import * as SolverImpl from "./internal/layout/solver.js";
import * as Visuals from "./internal/layout/visual.js";
export { Axis, Direction, Rule, Settings, Side, Targets } from "./internal/layout/layoutTypes.js";
export type { EffectEngine, Engine, EngineInfo, EngineMeta, Graph, Placed, RunOptions, Spacing, Tag } from "./internal/layout/layoutTypes.js";
/** Where the layout rule at `index` sits in a model, for a problem about it or a fix that removes it. */
export declare const ruleAt: (index: number) => string;
/** Later settings win per key; rules concatenate, and a later rule wins for the dimensions it places. */
export declare const ReducerSettings: Reducer.Reducer<Settings>;
/** Alias for `ReducerSettings` as a `Combiner`. */
export declare const combiner: Combiner.Combiner<Settings>;
/** Layered (Sugiyama): honours Pin (as rank and order), Order, Rank, Align, Port, Group, Size, Nudge. */
export declare const layered: Engine;
/** Trees and mind maps: honours Order, Port, Group, Size, Nudge. */
export declare const tree: Engine;
/** Rows and columns, with wire sides (today's Architecture placer, ported): honours Pin (to a cell), Order, Align, Port, Group, Size, Nudge. */
export declare const grid: Engine;
/** Rings around a centre: honours Order, Rank, Group, Size, Nudge. */
export declare const radial: Engine;
/** Stress majorization: honours Pin (exact), Align, Distribute, Gap, Near, Group, Size, Nudge. */
export declare const stress: Engine;
/** The phone rail: one column of stops with branches as indented runs. Honours Order, Nudge. */
export declare const rail: Engine;
/** Pinned parts where they are pinned, the rest in a grid after them. Honours Pin, Size, Nudge. */
export declare const manual: Engine;
/**
 * The built-in engines, in the order a group looks for one it names: what a group may name whatever engines a run is
 * handed. A fixed list: importing this module registers nothing, and an engine of one's own is named only when a run is
 * handed it (`RunOptions.engines`, `Diagram.DrawEnv.engines`).
 */
export declare const builtins: ReadonlyArray<Engine>;
/**
 * A custom engine: plain (`run`), or one that waits (`effect`). Either way the composer finishes its placement:
 * groups laid out on their own when it honours Group (else boxed round their members), lines it leaves unrouted
 * routed, and the rules it says it honours checked, a miss coming back as `unmet`.
 */
export declare const engine: {
    (options: Engine): Engine;
    (options: EffectEngine): EffectEngine;
};
/** Engines a host offers by name, for models and files that name one the type does not ship. */
export interface Registry {
    readonly engines: Readonly<Record<string, Engine | EffectEngine>>;
}
declare const Engines_base: Context.Reference<Registry>;
/** Empty by default: each type brings the engines it uses, so a pie never loads a graph layout. */
export declare class Engines extends /*#__PURE__*/ Engines_base {
}
/**
 * Offers engines by name to everything drawn inside, merged over the outer `Engines`: an inner engine wins over an
 * outer one of the same name, and leaving the layer's scope takes the offer back. Offering never chooses; a model or a
 * group names the engine it wants.
 */
export declare const register: (engines: ReadonlyArray<Engine | EffectEngine>) => Layer.Layer<never>;
/** `register` by its first name. */
export declare const provide: (engines: ReadonlyArray<Engine | EffectEngine>) => Layer.Layer<never>;
/**
 * The engine to run, from the settings, then the type's default. Unknown names and rules the chosen engine does
 * not honour come back as problems whose fix names an engine that does; a group's own engine is chosen the same way.
 */
export declare const pick: (available: ReadonlyArray<Engine>, settings: Settings, fallback: Engine) => {
    readonly engine: Engine;
    readonly problems: ReadonlyArray<Problem.Problem>;
};
/** An engine that runs several and keeps the placement with the lowest score (fewest crossings by default). */
export declare const best: (engines: ReadonlyArray<Engine>, score?: (placed: Placed) => number) => Engine;
/**
 * The least width a graph's placement by `engine` spans, known before it is placed: by the layered engine with no
 * rules, its ranks' extent; by any other, its widest part; with groups, each group's own inside its parent's, as the
 * composer lays them out (0 when the engine does not lay its groups out one by one). A form's `needs` reads it. Plain.
 */
export declare const leastWidth: (engine: Engine, graph: Graph, spacing: Spacing, options?: RunOptions) => number;
/** Node ids in topological order along the flow: back edges reversed, ties in input order. Plain. */
export declare const flowOrder: (nodes: ReadonlyArray<{
    readonly id: string;
}>, edges: ReadonlyArray<{
    readonly from: string;
    readonly to: string;
}>) => Array<string>;
/** A rule's target ids, once its selectors are expanded to ids (a selector here names only its `ids`). Plain. */
export declare const targetIds: (targets: Targets) => ReadonlyArray<string>;
/** Each node's index in the graph, by id. Plain. */
export declare const nodeIndex: (graph: Graph) => Map<string, number>;
/** Each node's size with the graph's `Size` rules applied, each kept within 0 to 65,536 px. Plain. */
export declare const sizes: (graph: Graph, index: ReadonlyMap<string, number>) => {
    readonly w: Float64Array;
    readonly h: Float64Array;
};
/** Crossings, total edge length, bends, area and aspect ratio of a placement. Plain. */
export declare const quality: (graph: Graph, placed: Placed) => {
    readonly crossings: number;
    readonly length: number;
    readonly bends: number;
    readonly area: number;
    readonly aspect: number;
};
/** Whether an engine waits (`EffectEngine`, placed by `effect`) rather than runs in slices (`Engine`). Plain. */
export declare const isEffectEngine: (engine: Engine | EffectEngine) => engine is EffectEngine;
/**
 * What an engine supports in the solver contract's terms (`Solver.Capabilities`): its own `capabilities`, else its
 * `honors` as the tags it meets, claiming neither seeding, reuse nor determinism. Plain.
 */
export declare const capabilitiesOf: (engine: EngineInfo) => Solver.Capabilities;
/**
 * A graph as the solver contract's request, of the `kind` its engine is named: what a request can carry travels (a
 * pin on both axes, an order across the flow, a rank, a `Port` rule as ports fixed to their sides, where the nodes
 * were before); a group's padding and label, `minlen` and any other rule do not. Plain.
 */
export declare const requestOf: (kind: string, graph: Graph, spacing: Spacing) => Solver.LayoutRequest;
/**
 * A solver's answer as the placement a drawing paints, routes straight: a rule among `honours` is unmet when the
 * solver left its tag unhonoured, or a request could not carry it. Plain.
 */
export declare const placementOf: (graph: Graph, placed: Solver.Placed, honours: ReadonlyArray<string>) => Placed;
/** The tags of an engine's rules a solver honours too, and a request can carry: what the engine keeps under it. Plain. */
export declare const honoursOf: (engine: Engine, solver: Solver.Capabilities) => ReadonlyArray<Tag>;
/**
 * The solver contract kept by one engine: a request read as a graph (a node another names as its `parent` is a
 * group), the engine run in slices within the fiber's budget, and its placement read back as boxes and polylines.
 * Rule tags the engine does not honour, or honours but missed, come back in `Placed.unhonored`.
 */
export declare const layerEngine: (engine: Engine | EffectEngine) => Layer.Layer<Solver.Solver>;
/**
 * The built-in engines as a solver, with any engine offered by name (`register`) in place of a built-in of its name
 * or after them: a request's `kind` names its engine, else it is laid out by `layered`. Pure: no host, no worker.
 */
export declare const layerBuiltins: Layer.Layer<Solver.Solver>;
/**
 * Whether a solver places as the built-in engines in process do: one `layerBuiltins` built, or a `singlePass` of one,
 * or a `route` whose every solver is one (a mark carried as data on the solver). With a `request`, also true when a
 * hybrid `route` (or `singlePass` around it) sends that request to built-ins, so a draw keeps small graphs on its own
 * engines while routing other requests through the solver.
 */
export declare const isBuiltins: (solver: Context.Service.Shape<typeof Solver.Solver>, request?: Solver.LayoutRequest) => boolean;
/** One route of `route`: requests `when` holds for go to the solver its `layer` builds. */
export type Route<E = never, R = never> = SolverImpl.Route<E, R>;
/**
 * Input routing over solvers: each route's layer built once, and every request sent to exactly one solver, the first
 * route whose `when` holds, else `otherwise`. Together they support what all of them do.
 *
 * @example
 * Layout.route([{ when: (r) => r.nodes.length > 500, layer: Elk.layerElk }], Layout.layerBuiltins)
 */
export declare const route: <E1 = never, R1 = never, E2 = never, R2 = never>(routes: ReadonlyArray<Route<E1, R1>>, otherwise: Layer.Layer<Solver.Solver, E2, R2>) => Layer.Layer<Solver.Solver, E1 | E2, R1 | R2>;
/**
 * The solver a layer builds, run at most once per distinct request: equal requests, concurrent or later, share one
 * solve (an `effect/Cache` of up to `capacity` placements, 256 by default).
 */
export declare const singlePass: <E, R>(layer: Layer.Layer<Solver.Solver, E, R>, capacity?: number) => Layer.Layer<Solver.Solver, E, R>;
/** How `solveAll` runs: how many distinct requests at once, and how many a batch gathers. */
export type SolveAllOptions = SolverImpl.SolveAllOptions;
/**
 * Solves many requests (sibling subgraphs, say) with the solver in context: the distinct ones concurrently, each
 * once, gathered into batches of at most `batch` (`RequestResolver.batchN`), every request answered in order.
 */
export declare const solveAll: (requests: ReadonlyArray<Solver.LayoutRequest>, options?: SolveAllOptions) => Effect.Effect<ReadonlyArray<Solver.Placed>, Solver.LayoutError, Solver.Solver>;
/** Options of `visualGraph`. */
export type VisualGraphOptions = Visuals.GraphOptions;
/** Options of `visualTrack`. */
export type VisualTrackOptions = Visuals.TrackOptions;
/**
 * A graph laid out inside a visual (`Visual.customLayout`): its nodes and labels measured, an engine (`layered` by
 * default) run on their sizes, each child put at its box and each edge drawn along its route. It waits, so the
 * visual is `"async"`.
 */
export declare const visualGraph: (options: VisualGraphOptions) => Visual.Visual<"async">;
/** Items laid out on named tracks inside a visual (`Track.solve` on their measured sizes): synchronous. */
export declare const visualTrack: (options: VisualTrackOptions) => Visual.Visual<"sync">;
