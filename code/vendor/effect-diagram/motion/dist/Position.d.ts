import type * as Duration from "effect/Duration";
import * as Schema from "effect/Schema";
/** A clip's place on a timeline. */
export type Position = {
    readonly _tag: "AfterPrevious";
    readonly offsetMs: number;
} | {
    readonly _tag: "WithPrevious";
    readonly offsetMs: number;
} | {
    readonly _tag: "AtEnd";
    readonly offsetMs: number;
} | {
    readonly _tag: "AtLabel";
    readonly label: string;
    readonly offsetMs: number;
} | {
    readonly _tag: "Absolute";
    readonly atMs: number;
} | {
    readonly _tag: "Percent";
    readonly of: "previous" | "self";
    readonly percent: number;
};
/** `offset` after the clip added before it ends (GSAP `">"`): the default. */
export declare const after: (offset_?: Duration.Input) => Position;
/** `offset` after the clip added before it starts (GSAP `"<"`). */
export declare const withPrev: (offset_?: Duration.Input) => Position;
/** `offset` after everything on the timeline so far ends (GSAP `"+=0"`). */
export declare const atEnd: (offset_?: Duration.Input) => Position;
/** `offset` after a label; at the end, with a problem, when no label has the name. */
export declare const atLabel: (label: string, offset_?: Duration.Input) => Position;
/** At a time from the timeline's start. */
export declare const at: (time: Duration.Input) => Position;
/**
 * A percent of a clip's length: of the clip before, from its start (GSAP `"<25%"`); of the clip itself, from where
 * the clip before ends (GSAP `"-=25%"` is `percent("self", -25)`).
 */
export declare const percent: (of: "previous" | "self", percent_: number) => Position;
/** Whether a value is a position. Total: any value may be asked. */
export declare const isPosition: (u: unknown) => u is Position;
/** A position as data, for specs written to files or by a model. */
export declare const PositionSchema: Schema.Codec<Position>;
