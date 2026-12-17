/**
 * The layout contract `Layout` shares with its engines and composer (`./compose.ts`, `./place.ts`, `./engines/*`):
 * the rule and settings Schemas, and the graph an engine places, its spacing, its placement and the engine itself.
 * `Layout` re-exports them. The engines import only its types, so a page that only draws loads no Schema.
 */
import type * as Kernel from "@effect-diagram/doc/Kernel";
import * as Part from "@effect-diagram/doc/Part";
import type * as Problem from "@effect-diagram/doc/Problem";
import type * as Solver from "@effect-diagram/scene/Solver";
import type * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
export declare const Direction: Schema.Literals<readonly ["TB", "BT", "LR", "RL"]>;
export type Direction = typeof Direction.Type;
export declare const Axis: Schema.Literals<readonly ["x", "y"]>;
export type Axis = typeof Axis.Type;
/** A port side: flow-relative sides turn with the drawing; fixed sides do not. */
export declare const Side: Schema.Literals<readonly ["before", "after", "start", "end", "top", "right", "bottom", "left"]>;
export type Side = typeof Side.Type;
/** Parts by id (`review`, or `nodes/review` when ids repeat across collections) or by selector. */
export type Targets = ReadonlyArray<string> | Part.Select;
export declare const Targets: Schema.Codec<Targets, Targets>;
/** A layout rule. Every rule is JSON: in a model's `layout`, a file, Mermaid front matter, props, or an agent's edit. */
declare const RuleSchema: Schema.TaggedUnion<{
    readonly Group: Schema.TaggedStruct<"Group", {
        readonly group: Schema.String;
        readonly direction: Schema.optionalKey<Schema.Literals<readonly ["TB", "BT", "LR", "RL"]>>;
        readonly engine: Schema.optionalKey<Schema.String>;
        readonly gap: Schema.optionalKey<Schema.Finite>;
    }>;
    readonly Pin: Schema.TaggedStruct<"Pin", {
        readonly part: Schema.String;
        readonly x: Schema.optionalKey<Schema.Finite>;
        readonly y: Schema.optionalKey<Schema.Finite>;
        readonly form: Schema.optionalKey<Schema.String>;
    }>;
    readonly Order: Schema.TaggedStruct<"Order", {
        readonly targets: Schema.Codec<Targets, Targets, never, never>;
        readonly axis: Schema.optionalKey<Schema.Literals<readonly ["flow", "across"]>>;
        readonly by: Schema.optionalKey<Schema.String>;
    }>;
    readonly Rank: Schema.TaggedStruct<"Rank", {
        readonly targets: Schema.Codec<Targets, Targets, never, never>;
        readonly rank: Schema.Literals<readonly ["same", "first", "last"]>;
    }>;
    readonly Align: Schema.TaggedStruct<"Align", {
        readonly targets: Schema.Codec<Targets, Targets, never, never>;
        readonly axis: Schema.Literals<readonly ["x", "y"]>;
        readonly at: Schema.optionalKey<Schema.Literals<readonly ["start", "center", "end"]>>;
    }>;
    readonly Distribute: Schema.TaggedStruct<"Distribute", {
        readonly targets: Schema.Codec<Targets, Targets, never, never>;
        readonly axis: Schema.Literals<readonly ["x", "y"]>;
    }>;
    readonly Nudge: Schema.TaggedStruct<"Nudge", {
        readonly targets: Schema.Codec<Targets, Targets, never, never>;
        readonly dx: Schema.optionalKey<Schema.Finite>;
        readonly dy: Schema.optionalKey<Schema.Finite>;
    }>;
    readonly Gap: Schema.TaggedStruct<"Gap", {
        readonly from: Schema.String;
        readonly to: Schema.String;
        readonly axis: Schema.Literals<readonly ["x", "y"]>;
        readonly min: Schema.Finite;
    }>;
    readonly Near: Schema.TaggedStruct<"Near", {
        readonly targets: Schema.Codec<Targets, Targets, never, never>;
        readonly gap: Schema.optionalKey<Schema.Finite>;
    }>;
    readonly Port: Schema.TaggedStruct<"Port", {
        readonly lines: Schema.Codec<Targets, Targets, never, never>;
        readonly end: Schema.Literals<readonly ["from", "to", "both"]>;
        readonly side: Schema.Literals<readonly ["before", "after", "start", "end", "top", "right", "bottom", "left"]>;
        readonly order: Schema.optionalKey<Schema.Finite>;
    }>;
    readonly Size: Schema.TaggedStruct<"Size", {
        readonly targets: Schema.Codec<Targets, Targets, never, never>;
        readonly width: Schema.optionalKey<Schema.Finite>;
        readonly height: Schema.optionalKey<Schema.Finite>;
        readonly minWidth: Schema.optionalKey<Schema.Finite>;
        readonly aspect: Schema.optionalKey<Schema.Finite>;
    }>;
}>;
export type Rule = typeof RuleSchema.Type;
export declare const Rule: Schema.Codec<Rule, Rule>;
export type Tag = Rule["_tag"];
/** What a model, a file or a draw may ask of layout. Absent keys are the library's to decide, per width. */
export interface Settings {
    readonly engine?: string | undefined;
    readonly direction?: Direction | undefined;
    readonly spacing?: {
        readonly node?: number | undefined;
        readonly rank?: number | undefined;
    } | undefined;
    readonly routes?: "curved" | "orthogonal" | "straight" | undefined;
    readonly edgeLabels?: "inline" | "beside" | "notes" | undefined;
    readonly forms?: ReadonlyArray<string> | undefined;
    readonly rules?: ReadonlyArray<Rule> | undefined;
}
export declare const Settings: Schema.Codec<Settings, Settings>;
/** A graph to place: sized nodes, edges with ports and label sizes, nested groups, rules, previous positions. */
export interface Graph {
    readonly direction: Direction;
    readonly nodes: ReadonlyArray<{
        readonly id: string;
        readonly width: number;
        readonly height: number;
        readonly group?: string | undefined;
    }>;
    readonly edges: ReadonlyArray<{
        readonly id: string;
        readonly from: string;
        readonly to: string;
        readonly label?: {
            readonly width: number;
            readonly height: number;
        } | undefined;
        /** The fewest ranks the edge spans (Mermaid's extra dashes); default 1. */
        readonly minlen?: number | undefined;
    }>;
    readonly groups: ReadonlyArray<{
        readonly id: string;
        readonly parent?: string | undefined;
        readonly padding: number;
        readonly label?: {
            readonly width: number;
            readonly height: number;
        } | undefined;
    }>;
    /** Rules with selectors already expanded to ids. */
    readonly rules: ReadonlyArray<Rule>;
    /** Where parts sat before this edit: engines start from it, so an edit moves only what it must. */
    readonly previous?: ReadonlyMap<string, {
        readonly x: number;
        readonly y: number;
    }> | undefined;
    /** The form being drawn (`Fit`): a `Pin` with another `form` is left out. */
    readonly form?: string | undefined;
}
export interface Spacing {
    readonly node: number;
    readonly rank: number;
    readonly edge: number;
}
/** Positions and routes in node, edge and group order; typed arrays inside. */
export interface Placed {
    readonly width: number;
    readonly height: number;
    readonly x: Float64Array;
    readonly y: Float64Array;
    /** Per edge: flat cubic Bezier points. */
    readonly routes: ReadonlyArray<Float64Array>;
    /** Per group: x, y, width, height. */
    readonly groups: Float64Array;
    /** Per edge: the label centre (x, y) the engine chose, when it places labels (layered puts them on a half rank). */
    readonly labels?: Float64Array | undefined;
    /** Rules the engine honours but could not meet (a pin inside another node, a cycle of orders). */
    readonly unmet: ReadonlyArray<Rule>;
    /**
     * Where the content starts when it passes the top or left edge and stays there (an engine that honours `Pin` keeps a
     * box pinned past it where it is pinned): the least x and y, the one below 0 or 0. Absent, the content starts at 0.
     */
    readonly origin?: {
        readonly x: number;
        readonly y: number;
    } | undefined;
    /**
     * What the composer found on the way, each `at` a rule's place in the graph's `rules` (`/layout/rules/2`), which
     * a drawing maps to the model's: a rule a group's engine does not honour, a clash, a pin against the flow, a rule
     * that names no part.
     */
    readonly problems?: ReadonlyArray<Problem.Problem> | undefined;
}
/** What a run is handed besides the graph and its spacing. */
export interface RunOptions {
    /**
     * The engines a group in the graph may name: a draw's (`Diagram.DrawEnv.engines`), the type's own first. A name
     * none of them has goes to the built-in engines (`Layout.builtins`). An engine that runs another hands these on.
     */
    readonly engines?: ReadonlyArray<Engine> | undefined;
}
/**
 * What the group composer knows of an engine, carried on the engine itself: a wrapped or copied engine says the same,
 * and an engine of one's own may say it too. Absent, every field is false.
 */
export interface EngineMeta {
    /** It lays a graph's groups out itself, as a whole, rather than level by level (grid). */
    readonly wholeGraph: boolean;
    /** It places along a flow, where a pin can fall before the lines into it (layered). */
    readonly flowOriented: boolean;
    /** Its straight lines are routed round the parts they cross (manual). */
    readonly obstacleDetour: boolean;
    /**
     * Its routes are its own, and its placement is kept as it comes, with no routing or rule check after it. (Not
     * `Solver.Capabilities.deterministic`, which says equal requests give equal placements.)
     */
    readonly ownsRoutes: boolean;
}
/** What every engine says of itself, whether it runs in slices (`Engine`) or waits (`EffectEngine`). */
export interface EngineInfo {
    readonly name: string;
    readonly honors: ReadonlyArray<Tag>;
    /** What the composer knows of the engine (`EngineMeta`); absent, nothing. */
    readonly meta?: EngineMeta | undefined;
    /**
     * What the engine says it supports, in the solver contract's terms (`Solver.Capabilities`): the rule tags it meets
     * exactly as `Solver.LayoutRule` and `Layout.Rule` define them, whether it seeds from `previous`, and so on. Every
     * built-in and every `Layout.engine` carries one; absent, `Layout.capabilitiesOf` derives it from `honors`.
     */
    readonly capabilities?: Solver.Capabilities | undefined;
}
/** A layout engine: plain resumable code over a sized graph, which `Diagram.draw` runs in slices. */
export interface Engine extends EngineInfo {
    readonly run: (graph: Graph, spacing: Spacing, options?: RunOptions) => Kernel.Run<Placed>;
    /**
     * The engine each level of a grouped graph runs, for an engine composed for groups (every built-in, and each
     * `Layout.engine`); absent, the engine itself.
     */
    readonly level?: Engine | undefined;
}
/**
 * An engine that waits (`Layout.isEffectEngine` tells it from an `Engine`): an engine of one's own whose placement
 * comes from a Promise or a worker. `Diagram.draw` and its streams run `effect` on the graph the drawing builds and
 * hand the drawing the placement.
 */
export interface EffectEngine extends EngineInfo {
    readonly effect: (graph: Graph, spacing: Spacing) => Effect.Effect<Placed>;
}
export {};
