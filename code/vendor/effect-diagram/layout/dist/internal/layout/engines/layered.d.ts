import type * as Layout from "../layoutTypes.js";
/** Least width a placement of a flat graph with no rules spans, from its ranks alone. */
export declare const leastExtent: (g: Layout.Graph, s: Layout.Spacing) => number;
/** The flat layered engine; `Layout.layered` is this one run through the composer. */
export declare const layered: Layout.Engine;
