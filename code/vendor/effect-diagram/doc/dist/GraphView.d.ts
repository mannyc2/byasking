import * as Graph from "effect/Graph";
import type * as Part from "./Part.js";
/**
 * The model's graph: vertex data and edge data are the parts' refs.
 * @stability unstable
 */
export declare const of: <M, E>(self: Part.Cataloged<M, E>) => (model: M) => Graph.DirectedGraph<Part.Ref, Part.Ref>;
