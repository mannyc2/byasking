import type * as Layout from "./layoutTypes.js";
type Graph = Layout.Graph;
type Placed = Layout.Placed;
type Engine = Layout.Engine;
type Tag = Layout.Tag;
/**
 * The least width a graph's placement by `engine` spans, before it is placed: a level's least, with each group's own
 * inside its parent's as the composer lays them out; 0 when the engine does not lay its groups out one by one.
 */
export declare const leastWidth: (engine: Engine, graph: Graph, spacing: Layout.Spacing, options?: Layout.RunOptions) => number;
/**
 * An engine composed for groups: each group laid out on its own by its own engine, then put together. It runs
 * `engine`'s level engine on each level (`Engine.level`) and says what `engine` says of itself (`Engine.meta`), both
 * as its own fields, so a copy or a wrapper of it composes the same.
 */
export declare const withGroups: (engine: Engine) => Engine;
export declare const layered: Engine;
export declare const grid: Engine;
export declare const manual: Engine;
export declare const rail: Engine;
export declare const tree: Engine;
export declare const radial: Engine;
export declare const stress: Engine;
/**
 * The built-in engines, each a group may name whatever engines a run is handed: a fixed list, so importing layout
 * registers nothing, and an engine of one's own is named only when a run is handed it (`RunOptions.engines`).
 */
export declare const builtins: ReadonlyArray<Engine>;
/**
 * A placement made elsewhere (an engine that waits) finished as a composed one: groups boxed, lines routed, rules
 * checked; within `maxUnits` (one level, so it finishes in one step). Past them, the placement as it came, its labels
 * the engine's or none (`NaN`, as a composed placement leaves a label no one placed), and a `too-large` problem that
 * says the finishing ran out of units.
 */
export declare const settle: (graph: Graph, placed: Placed, engine: {
    readonly name: string;
    readonly honors: ReadonlyArray<Tag>;
}, spacing?: Layout.Spacing, maxUnits?: number) => Placed & {
    readonly labels: Float64Array;
};
export {};
