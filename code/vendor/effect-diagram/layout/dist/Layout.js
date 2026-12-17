/**
 * Layout freedom, as data beside the model: a ladder whose rungs compose per group.
 *
 * 1. Automatic: the type's engine and defaults, re-formed for the width (see `Fit`).
 * 2. Hints: `engine`, `direction`, `spacing`, `routes`, `edgeLabels`.
 * 3. Partial constraints on some parts: `Pin` (one axis or both, per form), `Align`, `Distribute`, `Order` (by
 *    hand or by a model field), `Rank`, `Gap`, `Near`, `Size`.
 * 4. Ports: where a line leaves and enters, by flow-relative side (`before`, `after`, `start`, `end`, which turn
 *    when a form turns the drawing) or fixed side, and its order among the lines on that side.
 * 5. Per group: a group laid out on its own, in its own direction, by its own engine, so layouts mix.
 * 6. A custom engine: any `Engine` value; it lists the rules it honours. An engine that waits (its placement from a
 *    Promise or a worker) is an `EffectEngine`, which `Diagram.draw` awaits. ELK is a solver (`Elk.layerElk`).
 * 7. Manual: pins on every part, or `Nudge` offsets after placement, which every type honours but those whose
 *    places are their meaning (packet's bit grid, railroad's track, treemap's tiling), which say it is unhonored.
 *
 * Rules address parts by id or by `Part.Select`, so one vocabulary works on all 33 types. Each engine lists the
 * rules it honours; any other comes back as `unhonored` with a fix naming an engine that honours it, a rule it
 * could not meet as `unmet`. Nothing is dropped silently. The engines and the composer are plain code
 * (internal/layout/), so a page that only draws loads no Schema.
 *
 * @since 1.0.0
 */
import * as Kernel from "@effect-diagram/doc/Kernel";
import * as Solver from "@effect-diagram/scene/Solver";
import * as Array from "effect/Array";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Record from "effect/Record";
import * as Reducer from "effect/Reducer";
import * as Struct from "effect/Struct";
import * as Compose from "./internal/layout/compose.js";
import * as Contract from "./internal/layout/contract.js";
import * as GraphOps from "./internal/layout/graphOps.js";
import * as Pick from "./internal/layout/pick.js";
import * as Place from "./internal/layout/place.js";
import * as SolverImpl from "./internal/layout/solver.js";
import * as Visuals from "./internal/layout/visual.js";
export { Axis, Direction, Rule, Settings, Side, Targets } from "./internal/layout/layoutTypes.js";
/** Where the layout rule at `index` sits in a model, for a problem about it or a fix that removes it. */
export const ruleAt = (index) => `/layout/rules/${index}`;
/** `base` with each field `patch` sets, to anything but `undefined`, put over it. */
const defined = (base, patch) => {
    const out = { ...base };
    for (const k of Struct.keys(patch)) {
        const v = patch[k];
        if (v !== undefined)
            out[k] = v;
    }
    return out;
};
/** Later settings win per key (skipping explicit `undefined`); spacing merges, rules concatenate. */
const combineSettings = (a, b) => {
    const spacing = a.spacing && b.spacing ? defined(a.spacing, b.spacing) : b.spacing ?? a.spacing;
    const rules = a.rules && b.rules ? [...a.rules, ...b.rules] : b.rules ?? a.rules;
    return defined(defined(a, b), { spacing, rules });
};
/** Later settings win per key; rules concatenate, and a later rule wins for the dimensions it places. */
export const ReducerSettings = /*#__PURE__*/ Reducer.make(combineSettings, {});
/** Alias for `ReducerSettings` as a `Combiner`. */
export const combiner = ReducerSettings;
/** Layered (Sugiyama): honours Pin (as rank and order), Order, Rank, Align, Port, Group, Size, Nudge. */
export const layered = Compose.layered;
/** Trees and mind maps: honours Order, Port, Group, Size, Nudge. */
export const tree = Compose.tree;
/** Rows and columns, with wire sides (today's Architecture placer, ported): honours Pin (to a cell), Order, Align, Port, Group, Size, Nudge. */
export const grid = Compose.grid;
/** Rings around a centre: honours Order, Rank, Group, Size, Nudge. */
export const radial = Compose.radial;
/** Stress majorization: honours Pin (exact), Align, Distribute, Gap, Near, Group, Size, Nudge. */
export const stress = Compose.stress;
/** The phone rail: one column of stops with branches as indented runs. Honours Order, Nudge. */
export const rail = Compose.rail;
/** Pinned parts where they are pinned, the rest in a grid after them. Honours Pin, Size, Nudge. */
export const manual = Compose.manual;
/**
 * The built-in engines, in the order a group looks for one it names: what a group may name whatever engines a run is
 * handed. A fixed list: importing this module registers nothing, and an engine of one's own is named only when a run is
 * handed it (`RunOptions.engines`, `Diagram.DrawEnv.engines`).
 */
export const builtins = Compose.builtins;
function custom(options) {
    if (!SolverImpl.isEffectEngine(options)) {
        return Compose.withGroups({ ...options, capabilities: options.capabilities ?? SolverImpl.capabilitiesOf(options) });
    }
    const { capabilities, effect, honors, meta, name } = options;
    return {
        name,
        honors,
        ...(meta === undefined ? {} : { meta }),
        capabilities: capabilities ?? SolverImpl.capabilitiesOf(options),
        effect: (graph, spacing) => Effect.flatMap(effect(graph, spacing), (p) => Effect.map(Kernel.Budget, (budget) => Compose.settle(graph, p, options, spacing, Kernel.limits(budget).maxUnits)))
    };
}
/**
 * A custom engine: plain (`run`), or one that waits (`effect`). Either way the composer finishes its placement:
 * groups laid out on their own when it honours Group (else boxed round their members), lines it leaves unrouted
 * routed, and the rules it says it honours checked, a miss coming back as `unmet`.
 */
export const engine = custom;
/** Empty by default: each type brings the engines it uses, so a pie never loads a graph layout. */
export class Engines extends /*#__PURE__*/ Context.Reference("effect-diagram/Layout/Engines", {
    defaultValue: () => ({ engines: {} })
}) {
}
/**
 * Offers engines by name to everything drawn inside, merged over the outer `Engines`: an inner engine wins over an
 * outer one of the same name, and leaving the layer's scope takes the offer back. Offering never chooses; a model or a
 * group names the engine it wants.
 */
export const register = (engines) => Layer.effect(Engines, Effect.map(Engines, (outer) => Engines.of({
    engines: { ...outer.engines, ...Record.fromIterableBy(engines, (e) => e.name) }
})));
/** `register` by its first name. */
export const provide = register;
/**
 * The engine to run, from the settings, then the type's default. Unknown names and rules the chosen engine does
 * not honour come back as problems whose fix names an engine that does; a group's own engine is chosen the same way.
 */
export const pick = Pick.pick;
/** An engine that runs several and keeps the placement with the lowest score (fewest crossings by default). */
export const best = Pick.best;
/**
 * The least width a graph's placement by `engine` spans, known before it is placed: by the layered engine with no
 * rules, its ranks' extent; by any other, its widest part; with groups, each group's own inside its parent's, as the
 * composer lays them out (0 when the engine does not lay its groups out one by one). A form's `needs` reads it. Plain.
 */
export const leastWidth = Compose.leastWidth;
/** Node ids in topological order along the flow: back edges reversed, ties in input order. Plain. */
export const flowOrder = GraphOps.flowOrder;
/** A rule's target ids, once its selectors are expanded to ids (a selector here names only its `ids`). Plain. */
export const targetIds = Place.targetIds;
/** Each node's index in the graph, by id. Plain. */
export const nodeIndex = Place.indexOf;
/** Each node's size with the graph's `Size` rules applied, each kept within 0 to 65,536 px. Plain. */
export const sizes = Place.sizes;
/** Crossings, total edge length, bends, area and aspect ratio of a placement. Plain. */
export const quality = Pick.quality;
/** Whether an engine waits (`EffectEngine`, placed by `effect`) rather than runs in slices (`Engine`). Plain. */
export const isEffectEngine = SolverImpl.isEffectEngine;
/**
 * What an engine supports in the solver contract's terms (`Solver.Capabilities`): its own `capabilities`, else its
 * `honors` as the tags it meets, claiming neither seeding, reuse nor determinism. Plain.
 */
export const capabilitiesOf = SolverImpl.capabilitiesOf;
/**
 * A graph as the solver contract's request, of the `kind` its engine is named: what a request can carry travels (a
 * pin on both axes, an order across the flow, a rank, a `Port` rule as ports fixed to their sides, where the nodes
 * were before); a group's padding and label, `minlen` and any other rule do not. Plain.
 */
export const requestOf = Contract.requestOf;
/**
 * A solver's answer as the placement a drawing paints, routes straight: a rule among `honours` is unmet when the
 * solver left its tag unhonoured, or a request could not carry it. Plain.
 */
export const placementOf = Contract.placementOf;
/** The tags of an engine's rules a solver honours too, and a request can carry: what the engine keeps under it. Plain. */
export const honoursOf = Contract.honoursOf;
/**
 * The solver contract kept by one engine: a request read as a graph (a node another names as its `parent` is a
 * group), the engine run in slices within the fiber's budget, and its placement read back as boxes and polylines.
 * Rule tags the engine does not honour, or honours but missed, come back in `Placed.unhonored`.
 */
export const layerEngine = (engine) => Layer.succeed(Solver.Solver, Solver.Solver.of(SolverImpl.solverOf([engine])));
/**
 * The built-in engines as a solver, with any engine offered by name (`register`) in place of a built-in of its name
 * or after them: a request's `kind` names its engine, else it is laid out by `layered`. Pure: no host, no worker.
 */
export const layerBuiltins = /*#__PURE__*/ Layer.effect(Solver.Solver, 
/*#__PURE__*/ Effect.map(Engines, (registry) => Solver.Solver.of(SolverImpl.markBuiltins(SolverImpl.solverOf([
    ...Array.map(Compose.builtins, (e) => registry.engines[e.name] ?? e),
    ...Array.filter(Record.values(registry.engines), (e) => !Array.some(Compose.builtins, (b) => b.name === e.name))
])))));
/**
 * Whether a solver places as the built-in engines in process do: one `layerBuiltins` built, or a `singlePass` of one,
 * or a `route` whose every solver is one (a mark carried as data on the solver). With a `request`, also true when a
 * hybrid `route` (or `singlePass` around it) sends that request to built-ins, so a draw keeps small graphs on its own
 * engines while routing other requests through the solver.
 */
export const isBuiltins = SolverImpl.isBuiltins;
/**
 * Input routing over solvers: each route's layer built once, and every request sent to exactly one solver, the first
 * route whose `when` holds, else `otherwise`. Together they support what all of them do.
 *
 * @example
 * Layout.route([{ when: (r) => r.nodes.length > 500, layer: Elk.layerElk }], Layout.layerBuiltins)
 */
export const route = SolverImpl.route;
/**
 * The solver a layer builds, run at most once per distinct request: equal requests, concurrent or later, share one
 * solve (an `effect/Cache` of up to `capacity` placements, 256 by default).
 */
export const singlePass = SolverImpl.singlePass;
/**
 * Solves many requests (sibling subgraphs, say) with the solver in context: the distinct ones concurrently, each
 * once, gathered into batches of at most `batch` (`RequestResolver.batchN`), every request answered in order.
 */
export const solveAll = SolverImpl.solveAll;
/**
 * A graph laid out inside a visual (`Visual.customLayout`): its nodes and labels measured, an engine (`layered` by
 * default) run on their sizes, each child put at its box and each edge drawn along its route. It waits, so the
 * visual is `"async"`.
 */
export const visualGraph = Visuals.visualGraph;
/** Items laid out on named tracks inside a visual (`Track.solve` on their measured sizes): synchronous. */
export const visualTrack = Visuals.visualTrack;
