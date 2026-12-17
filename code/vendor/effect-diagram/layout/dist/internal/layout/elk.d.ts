/**
 * The solver contract kept by ELK (the Eclipse Layout Kernel, as elkjs): a request written as ELK's JSON graph, with
 * every coordinate in the root's frame, and its answer decoded back (`effect/Schema`, no casts) as boxes, polylines,
 * label centres and port places.
 */
import * as Solver from "@effect-diagram/scene/Solver";
import type * as Context from "effect/Context";
import * as Schema from "effect/Schema";
/** What a solve needs of ELK: elkjs's `layout`, in process or behind a worker. */
export interface Api {
    layout(graph: unknown): PromiseLike<unknown>;
}
/** The tags ELK meets exactly as the contract defines them. */
export declare const capabilities: Solver.Capabilities;
interface Out {
    readonly id: string;
    readonly x?: number | undefined;
    readonly y?: number | undefined;
    readonly width?: number | undefined;
    readonly height?: number | undefined;
    readonly children?: ReadonlyArray<Out> | undefined;
    readonly ports?: ReadonlyArray<{
        readonly id: string;
        readonly x?: number | undefined;
        readonly y?: number | undefined;
    }> | undefined;
    readonly edges?: ReadonlyArray<Edge> | undefined;
}
declare const EdgeSchema: Schema.Struct<{
    readonly id: Schema.String;
    readonly sections: Schema.optional<Schema.$Array<Schema.Struct<{
        readonly startPoint: Schema.Struct<{
            readonly x: Schema.Finite;
            readonly y: Schema.Finite;
        }>;
        readonly endPoint: Schema.Struct<{
            readonly x: Schema.Finite;
            readonly y: Schema.Finite;
        }>;
        readonly bendPoints: Schema.optional<Schema.$Array<Schema.Struct<{
            readonly x: Schema.Finite;
            readonly y: Schema.Finite;
        }>>>;
    }>>>;
    readonly labels: Schema.optional<Schema.$Array<Schema.Struct<{
        readonly x: Schema.optional<Schema.Finite>;
        readonly y: Schema.optional<Schema.Finite>;
        readonly width: Schema.optional<Schema.Finite>;
        readonly height: Schema.optional<Schema.Finite>;
    }>>>;
}>;
type Edge = typeof EdgeSchema.Type;
/** A request as ELK's JSON graph: nodes nested under their parents, every edge at the root, coordinates absolute. */
export declare const graphOf: (request: Solver.LayoutRequest) => unknown;
/** ELK's answer as the contract's placement: boxes, polylines through each section, label centres, port places. */
export declare const placedOf: (request: Solver.LayoutRequest, out: Out) => Solver.Placed;
/** The solver contract over an ELK: each request laid out once by `layout`, its failure a `LayoutError`. */
export declare const solverOf: (api: Api) => Context.Service.Shape<typeof Solver.Solver>;
export {};
