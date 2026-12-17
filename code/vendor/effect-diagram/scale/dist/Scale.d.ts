/**
 * Scales map data to positions for charts, gantt and timelines. Times are plain numbers (epoch ms, see `Time`).
 * Automatic ticks are at most ten round steps (d3's and Mermaid's count), and a narrower room takes a coarser step
 * first. Thinning is reported as `thinned-ticks` (severity info).
 *
 * @since 1.0.0
 */
import * as Problem from "@effect-diagram/doc/Problem";
export type Kind = "linear" | "log" | "time" | "band" | "point";
export interface Scale {
    readonly kind: Kind;
    readonly domain: ReadonlyArray<number | string>;
    readonly range: readonly [number, number];
    readonly map: (value: number | string) => number;
    /** For band scales: the width of one band. */
    readonly bandwidth: number;
}
export declare const make: (options: {
    readonly kind: Kind;
    readonly domain: ReadonlyArray<number | string>;
    readonly range: readonly [number, number];
    readonly nice?: boolean | undefined;
    readonly padding?: number | undefined;
}) => Scale;
export interface Tick {
    readonly value: number | string;
    readonly label: string;
}
/** Every kth tick, the smallest k whose labels clear each other; `thinned-ticks` (severity info) when k > 1. Plain. */
export declare const thin: {
    (ticks: ReadonlyArray<Tick>, width: (label: string) => number): (scale: Scale) => Ticked;
    (scale: Scale, ticks: ReadonlyArray<Tick>, width: (label: string) => number): Ticked;
};
/** Ticks with the problems of fitting them. */
export interface Ticked {
    readonly ticks: ReadonlyArray<Tick>;
    /** `thinned-ticks` when some were left out. */
    readonly problems: ReadonlyArray<Problem.Problem>;
}
/** Tick values and labels that fit `room` px with labels measured by `width`; thinning is reported. Plain. */
export declare const ticks: {
    (options: TicksOptions): (scale: Scale) => Ticked;
    (scale: Scale, options: TicksOptions): Ticked;
};
/** What `ticks` fits labels into. */
export interface TicksOptions {
    /** The axis's length in px. */
    readonly room: number;
    /** A label's width in px. */
    readonly width: (label: string) => number;
    /** A value as its label; the scale's own format unless given. */
    readonly format?: (value: number) => string;
}
