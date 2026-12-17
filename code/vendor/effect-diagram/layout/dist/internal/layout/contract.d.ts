/**
 * The solver contract's request and answer (`Solver.LayoutRequest`, `Solver.Placed`, in the scene package) read both
 * ways. A solver over engines reads a request as the graph an engine places and that placement back as boxes and
 * polylines (`read`, `placedOf`); a drawing that meets a solver of another kind writes its graph as a request and reads
 * the solver's answer as the placement it paints (`requestOf`, `placementOf`).
 *
 * One rule table says what travels: a pin on both axes (a box's corner in a request, its centre in a graph), an order
 * across the flow, a rank, a line end's side (a port on its node, its node's ports fixed by a `PortConstraint`) and
 * where the nodes were before. A request's node whose id another node names as its `parent` is a group, laid out round
 * its members as the composer lays groups out. A group's padding and label, an edge's `minlen`, the spacing between
 * lines and any other rule have no place in a request, and a route a solver gives comes back straight.
 */
import * as Solver from "@effect-diagram/scene/Solver";
import type { Engine, Graph, Placed, Spacing, Tag } from "./layoutTypes.js";
/** The contract's tag for a graph's rule tag, if a request can carry it. */
export declare const contractTag: (tag: string) => string | undefined;
/** A request as the graph an engine places, and its spacing. */
export interface Read {
    readonly graph: Graph;
    readonly spacing: Spacing;
    /** The ids of the request's nodes that are groups (another node names them as its parent). */
    readonly groups: ReadonlySet<string>;
}
/** Reads a request as a graph: its groups (nodes others name as their parent), nodes, edges, rules and seeds. */
export declare const read: (request: Solver.LayoutRequest) => Read;
/**
 * A placement read back in the contract's terms: each node's box from its centre, each group's box, each routed
 * edge's anchor points and label centre, the content size, and the request's rule tags the engine did not honour or
 * could not meet.
 */
export declare const placedOf: (request: Solver.LayoutRequest, graph: Graph, placed: Placed, honours: ReadonlySet<string>) => Solver.Placed;
/** The tags of an engine's rules the solver honours too, and a request can carry. */
export declare const honoursOf: (engine: Engine, solver: Solver.Capabilities) => ReadonlyArray<Tag>;
/**
 * A graph as the contract's request, of the `kind` its engine is named: groups as nodes the members name as their
 * `parent`, edges with their labels' sizes, the rules a request can carry, and the spacing between nodes and ranks.
 */
export declare const requestOf: (kind: string, graph: Graph, spacing: Spacing) => Solver.LayoutRequest;
/**
 * The solver's answer as the placement a drawing paints: each node at its box's centre, each group's box, each route
 * as straight cubic segments, each label's centre (`NaN` where the solver chose none), the content's size and where it
 * starts. A rule is unmet when the solver said its tag went unhonoured, or the request could not carry it.
 */
export declare const placementOf: (graph: Graph, placed: Solver.Placed, honours: ReadonlyArray<string>) => Placed;
