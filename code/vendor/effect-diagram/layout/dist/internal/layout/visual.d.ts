/**
 * Layouts inside a `Visual` tree, through its public seam (`Visual.customLayout`, PAT-19): a graph placed by a layout
 * engine (`visualGraph`) and items on tracks (`visualTrack`), each child measured by the visual compiler first.
 */
import * as Solver from "@effect-diagram/scene/Solver";
import * as Visual from "@effect-diagram/scene/Visual";
import * as Tracks from "../../Track.js";
import type { Direction, EffectEngine, Engine, Rule } from "./layoutTypes.js";
/** Options of `visualGraph`. */
export interface GraphOptions {
    /** Identifies the layout for the visual compiler's cache. */
    readonly key: string;
    /** Bump it when the graph's meaning changes without its children changing. */
    readonly version: number;
    /** The flow (default `"TB"`). */
    readonly direction?: Direction | undefined;
    /**
     * The nodes, each a visual measured before placement, with the ports it shows. Each port is an anchor of its own
     * once placed: a point bound to `node.port` (`Visual.ref("a.out")`, its `center`), where the port's lines meet the
     * node, or on its side at its offset when none does.
     */
    readonly nodes: ReadonlyArray<{
        readonly id: string;
        readonly visual: Visual.Visual;
        readonly ports?: ReadonlyArray<Solver.PortSpec> | undefined;
    }>;
    /** The edges, each with an optional label: text, or a visual of one's own. */
    readonly edges: ReadonlyArray<{
        readonly id: string;
        readonly from: string;
        readonly to: string;
        readonly label?: string | Visual.Visual<"sync"> | undefined;
        /** The port of `from` the edge leaves by, one of its node's `ports`. */
        readonly fromPort?: string | undefined;
        /** The port of `to` the edge arrives at. */
        readonly toPort?: string | undefined;
    }>;
    /** Rules for the engine, reported back as unhonoured when it does not honour them. */
    readonly rules?: ReadonlyArray<Solver.LayoutRule> | undefined;
    /** The engine that places it; absent, the `Solver` in context, else `Layout.layered`. */
    readonly engine?: Engine | EffectEngine | undefined;
}
/**
 * A graph laid out inside a visual: the nodes and labels measured, the engine run on their sizes, each child put at
 * its box and each edge drawn along its route. The visual's box is the placement's frame (`Solver.Placed.frame`),
 * moved to start at 0, 0, so what an engine keeps past the top or left edge (a box pinned there) is inside it.
 */
export declare const visualGraph: (options: GraphOptions) => Visual.Visual<"async">;
/** Options of `visualTrack`. */
export interface TrackOptions {
    /** Identifies the layout for the visual compiler's cache. */
    readonly key: string;
    /** Bump it when the tracks' meaning changes without their items changing. */
    readonly version: number;
    /** The named lines on each axis, and the gap between neighbours. */
    readonly tracks: Tracks.Tracks;
    /** The items, each a visual measured before placement, spanning lines on each axis. */
    readonly items: ReadonlyArray<{
        readonly id: string;
        readonly visual: Visual.Visual;
        readonly x: Tracks.Span;
        readonly y: Tracks.Span;
    }>;
    /** Layout rules over the lines and items (`Layout.Rule`). */
    readonly rules?: ReadonlyArray<Rule> | undefined;
}
/** Items laid out on named tracks inside a visual (`Track.solve` on the measured sizes): synchronous. */
export declare const visualTrack: (options: TrackOptions) => Visual.Visual<"sync">;
