import type * as Problem from "@effect-diagram/doc/Problem";
import type * as Layout from "./layoutTypes.js";
type Placed = Layout.Placed;
type Engine = Layout.Engine;
/** Crossings (of lines with no end in common), total edge length, bends, area and aspect ratio of a placement. */
export declare const quality: (graph: Layout.Graph, placed: Placed) => {
    crossings: number;
    length: number;
    bends: number;
    area: number;
    aspect: number;
};
export declare const pick: (available: ReadonlyArray<Engine>, settings: Layout.Settings, fallback: Engine) => {
    readonly engine: Engine;
    readonly problems: ReadonlyArray<Problem.Problem>;
};
export declare const best: (engines: ReadonlyArray<Engine>, score?: (placed: Placed) => number) => Engine;
export {};
