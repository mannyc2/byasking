/**
 * The group composer: a graph's levels laid out inner first, each by its own engine in its own slices, then put
 * together (`withGroups`); the built-in engines composed this way; a finished placement settled (`settle`); and the
 * least width a composed placement spans. Plain.
 */
import * as Kernel from "@effect-diagram/doc/Kernel";
import * as Problem from "@effect-diagram/doc/Problem";
import * as Array from "effect/Array";
import * as Option from "effect/Option";
import { finish, verify } from "./assemble.js";
import { grid as gridFlat } from "./engines/grid.js";
import { layered as layeredFlat, leastExtent } from "./engines/layered.js";
import { manual as manualFlat } from "./engines/manual.js";
import { radial as radialFlat } from "./engines/radial.js";
import { rail as railFlat } from "./engines/rail.js";
import { stress as stressFlat } from "./engines/stress.js";
import { tree as treeFlat } from "./engines/tree.js";
import { build, flat, measure, metaOf, structure } from "./groups.js";
import * as P from "./place.js";
const compose = (engine, graph, spacing, pointer, flatOnly = false, options) => Kernel.make({
    init: () => ({
        k: structure(engine, graph, spacing, pointer, flatOnly, poolOf(options?.engines)),
        li: 0
    }),
    step: (s, budget) => {
        const id = s.k.order[s.li];
        if (id === undefined)
            return { units: 0, done: finish(s.k) };
        if (s.cur === undefined) {
            const level = build(s.k, id);
            const sp = level.gap === undefined ? spacing : { ...spacing, node: level.gap };
            s.cur = { level, run: flat(level.engine).run(level.graph, sp, options) };
        }
        const { level, run } = s.cur;
        const before = run.units;
        const placed = run.step(budget);
        const units = run.units - before;
        if (placed === undefined)
            return { units };
        const fe = flat(level.engine);
        level.placed = metaOf(level.engine).ownsRoutes
            ? placed
            : { ...P.withRoutes(level.graph, placed), unmet: [...placed.unmet, ...verify(level.graph, placed, fe.honors)] };
        measure(s.k, level);
        s.k.levels.set(level.id, level);
        s.cur = undefined;
        return ++s.li >= s.k.order.length ? { units, done: finish(s.k) } : { units };
    }
});
/**
 * A level's least width: laid out by the layered engine with no rules, its ranks' extent left to right, its widest
 * rank's row top to bottom; by any other engine, its widest part, which any placement spans.
 */
const least = (g, s, engine) => {
    if (flat(engine) === layeredLevel && g.rules.length === 0)
        return leastExtent(g, s);
    let widest = 0;
    for (const n of g.nodes)
        widest = Math.max(widest, n.width);
    return widest;
};
/**
 * The least width a graph's placement by `engine` spans, before it is placed: a level's least, with each group's own
 * inside its parent's as the composer lays them out; 0 when the engine does not lay its groups out one by one.
 */
export const leastWidth = (engine, graph, spacing, options) => {
    if (graph.groups.length === 0)
        return least(graph, spacing, engine);
    const k = structure(engine, graph, spacing, undefined, false, poolOf(options?.engines));
    if (!k.recursive)
        return 0;
    const wide = new Map();
    for (const id of k.order) {
        const l = build(k, id);
        const nodes = Array.map(l.graph.nodes, (n) => (k.groupIx.has(n.id) ? { ...n, width: wide.get(n.id) ?? 0 } : n));
        const own = least({ ...l.graph, nodes }, l.gap === undefined ? spacing : { ...spacing, node: l.gap }, l.engine);
        const b = k.graph.groups[k.groupIx.get(id) ?? -1];
        wide.set(id, b === undefined ? own : b.padding * 2 + Math.max(own, nodes.length === 0 ? 48 : 0, b.label?.width ?? 0));
    }
    return wide.get("") ?? 0;
};
const at = (graph) => (r) => {
    const i = graph.rules.indexOf(r);
    return i < 0 ? "/layout/rules" : `/layout/rules/${i}`;
};
const said = (c) => (c.problems.length === 0 ? c.placed : { ...c.placed, problems: c.problems });
/**
 * An engine composed for groups: each group laid out on its own by its own engine, then put together. It runs
 * `engine`'s level engine on each level (`Engine.level`) and says what `engine` says of itself (`Engine.meta`), both
 * as its own fields, so a copy or a wrapper of it composes the same.
 */
export const withGroups = (engine) => {
    const meta = engine.meta ?? flat(engine).meta;
    const capabilities = engine.capabilities ?? flat(engine).capabilities;
    const wrapped = {
        name: engine.name,
        honors: engine.honors,
        run: (graph, spacing, options) => Kernel.map(compose(wrapped, graph, spacing, at(graph), false, options), said),
        level: flat(engine),
        ...(meta === undefined ? {} : { meta }),
        ...(capabilities === undefined ? {} : { capabilities })
    };
    return wrapped;
};
/**
 * A built-in's level engine with what it says of itself: each places its own routes and keeps them. Its capabilities
 * are its `honors` less the rules it keeps only in its own sense, not the contract's (`Solver.LayoutRule`): layered
 * and grid read `Pin` as a rank and an order or a cell, and stress pins before it moves the drawing to the origin, not
 * at an exact place; grid orders cells in reading order, rail and tree along the flow, and radial ranks in rings and
 * orders around them, not along a rank. `capabilitiesHonestLaw` holds each to every tag it lists.
 */
const builtin = (engine, meta = {}, said = {}) => ({
    ...engine,
    meta: { wholeGraph: false, flowOriented: false, obstacleDetour: false, ownsRoutes: true, ...meta },
    capabilities: {
        // An engine that keeps `Port` sides keeps a port's side: the contract's `PortConstraint`.
        honours: new Set([
            ...Array.filter(engine.honors, (tag) => !(said.loose ?? []).includes(tag)),
            ...(engine.honors.includes("Port") && !(said.loose ?? []).includes("Port") ? ["PortConstraint"] : [])
        ]),
        interactive: said.interactive ?? false,
        incremental: false,
        deterministic: true
    }
});
/** The layered engine's level engine: `least` reads its own extent, before placement. */
const layeredLevel = /*#__PURE__*/ builtin(layeredFlat, { flowOriented: true }, { loose: ["Pin"] });
export const layered = /*#__PURE__*/ withGroups(layeredLevel);
export const grid = /*#__PURE__*/ withGroups(
/*#__PURE__*/ builtin(gridFlat, { wholeGraph: true }, { loose: ["Pin", "Order"] }));
export const manual = /*#__PURE__*/ withGroups(/*#__PURE__*/ builtin(manualFlat, { obstacleDetour: true }));
export const rail = /*#__PURE__*/ withGroups(/*#__PURE__*/ builtin(railFlat, {}, { loose: ["Order"] }));
export const tree = /*#__PURE__*/ withGroups(/*#__PURE__*/ builtin(treeFlat, {}, { loose: ["Order"] }));
export const radial = /*#__PURE__*/ withGroups(
/*#__PURE__*/ builtin(radialFlat, {}, { loose: ["Order", "Rank"] }));
export const stress = /*#__PURE__*/ withGroups(
/*#__PURE__*/ builtin(stressFlat, {}, { loose: ["Pin"], interactive: true }));
/**
 * The built-in engines, each a group may name whatever engines a run is handed: a fixed list, so importing layout
 * registers nothing, and an engine of one's own is named only when a run is handed it (`RunOptions.engines`).
 */
export const builtins = [layered, grid, manual, rail, tree, radial, stress];
/** The engines a group may name: those a run was handed, then each built-in whose name none of them has. */
const poolOf = (cur = []) => cur.length === 0
    ? builtins
    : [...cur, ...Array.filter(builtins, (e) => !Array.some(cur, (a) => a.name === e.name))];
const SETTLE = { node: 24, rank: 48, edge: 12 };
/**
 * A placement made elsewhere (an engine that waits) finished as a composed one: groups boxed, lines routed, rules
 * checked; within `maxUnits` (one level, so it finishes in one step). Past them, the placement as it came, its labels
 * the engine's or none (`NaN`, as a composed placement leaves a label no one placed), and a `too-large` problem that
 * says the finishing ran out of units.
 */
export const settle = (graph, placed, engine, spacing = SETTLE, maxUnits = Kernel.limits().maxUnits) => {
    const stub = { name: engine.name, honors: engine.honors, run: () => Kernel.done(placed) };
    const max = Number.isFinite(maxUnits) && maxUnits > 0 ? Math.round(maxUnits) : Kernel.limits().maxUnits;
    return Option.match(Kernel.drain(compose(stub, graph, spacing, at(graph), true), max), {
        onSome: said,
        onNone: () => ({
            ...placed,
            labels: placed.labels?.length === graph.edges.length * 2
                ? placed.labels
                : new Float64Array(graph.edges.length * 2).fill(NaN),
            problems: [
                ...(placed.problems ?? []),
                Problem.make("too-large", "", `finishing ${engine.name}'s placement ran past the budget's ${max} units: drawn as the engine placed it`, { expected: max })
            ]
        })
    });
};
