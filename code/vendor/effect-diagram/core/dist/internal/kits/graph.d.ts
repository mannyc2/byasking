/**
 * The drawing kit for graph-family types (flowchart first; state, class, ER, C4, architecture, block, requirement
 * and mind map share it). It measures every label once, sizes each shape round its label from the look's outline,
 * builds a `Layout.Graph` keyed by part keys (groups as nested boxes, rules with ids and selectors expanded), runs
 * the chosen engine as one resumable run, applies `Nudge`, and paints with the look's tokens: cards with 1 px
 * borders, 1.5 px lines with heads whose tips sit on the target's outline, labels on a canvas halo placed clear of
 * nodes and of each other (a parallel line bows aside and a self loop's label sits outside its loop), groups as
 * tinted boxes with captions. Edge labels go inline, or as numbered notes under the drawing. Layout problems are
 * deduplicated by code and `at`. Schema-free.
 *
 * With it, the helpers of the types that draw cards and compartments (class, ER, state, use case, requirement, agent
 * flow, C4, block): warnings for parts left out, notes linked to what they are for, and the hollow triangle of a
 * generalisation.
 *
 * Its stages: graphPrepare.ts (the spec, measured), graphArrange.ts (before and after layout) and graphPaint.ts
 * (painting and the frame), on graphGeometry.ts.
 */
import * as Kernel from "@effect-diagram/doc/Kernel";
import type * as Part from "@effect-diagram/doc/Part";
import * as Problem from "@effect-diagram/doc/Problem";
import * as Layout from "@effect-diagram/layout/Layout";
import type * as Look from "@effect-diagram/scene/Look";
import type * as Scene from "@effect-diagram/scene/Scene";
import type { DrawEnv, Form } from "../run/diagramTypes.js";
import { type Arranged } from "./graphArrange.js";
import { type EdgeSpec, type NodeSpec, type Prepared, type Spec } from "./graphPrepare.js";
/** How a graph type's `edges` are keyed, as the catalog keys them: an id, else `from->to`, else `#index`. */
export declare const EDGES: Part.Keying;
/** What the kit draws of a look rule's shaping fields: words' size, weight and face, node shapes, and line ends. */
export declare const DRAWS: ReadonlyArray<Look.Shaping>;
/**
 * Draws a graph spec: measure and size, lay out as one resumable run, place, paint, frame. `arrange` sees the
 * measured parts and the engine picked, and may grow nodes and add rules before layout (block's cells). `prepared`:
 * the spec already measured in this context, as a form's `needs` measured it.
 */
export declare const draw: (spec: Spec, context: DrawEnv, arrange?: (p: Prepared) => Arranged, prepared?: Prepared) => Kernel.Run<Scene.Scene>;
/**
 * A graph's forms, each filling only what the author left unset: tall, wide, narrow (labels as notes), and stacked
 * (as narrow, one box a row in one column, groups one under another in it, a line past the next box routed beside
 * the column) where boxes side by side would scroll.
 */
export declare const forms: ReadonlyArray<Form<unknown>>;
/**
 * A graph's engines: layered first (the default), then manual. Grid is the host's to offer by name
 * (`Layout.register([Layout.grid])`) for a model that names it, so a class diagram never loads it; the types that run
 * it (architecture, block, c4, swimlane, flowchart) list it themselves.
 */
export declare const engines: ReadonlyArray<Layout.Engine>;
/** A hollow triangle marker shared by class inheritance and use-case generalization. */
export declare const TRIANGLE: {
    readonly path: "M0 0L1 0.5L0 1Z";
    readonly size: 10;
    readonly filled: false;
};
/** Pushes an `omitted` warning onto `problems`. */
export declare const omit: (problems: Array<Problem.Problem>, at: string, message: string) => [];
/** Pushes an `omitted` warning for an edge whose `from` or `to` names no part. */
export declare const missingEnd: (problems: Array<Problem.Problem>, coll: string, key: string, fromMissing: boolean, singular: string, target: string) => [];
/** Appends note nodes and dotted `#for` edges onto `nodes` and `edges`. */
export declare const addNotes: <N extends {
    readonly id: string;
    readonly text: string;
    readonly for?: string | undefined;
}>(list: ReadonlyArray<N> | undefined, nodes: Array<NodeSpec>, edges: Array<EdgeSpec>, target: (id: string) => string | undefined, group?: (id: string | undefined) => string | undefined) => void;
