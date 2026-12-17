/**
 * `Story`'s implementation: building a story (each entry's model worked out as it is added, by its kind's rule),
 * drawing every entry in order (a scenario seeded from the base's drawing, a step from the one before), and compiling
 * the drawings into one `Motion.Timeline`.
 */
import * as Patch from "@effect-diagram/doc/Patch";
import type * as Solver from "@effect-diagram/scene/Solver";
import type * as Text from "@effect-diagram/text/Text";
import type * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import type * as Optic from "effect/Optic";
import * as Option from "effect/Option";
import type { Diagram, Drawn } from "./diagramTypes.js";
import { type DrawError } from "./draw.js";
import { type CompiledStory, type CompileOptions, type Entry, type EntryOptions, type Story } from "./storyTypes.js";
/** A story's rest between entries unless it is given one, in ms. */
export declare const HOLD = 600;
/** Whether a value is a story: it carries the story brand. Total: any value may be asked. */
export declare const isStory: (u: unknown) => u is Story<unknown, unknown>;
/** A duration in ms, or none for one not given or not a finite length. */
export declare const msOf: (input: Duration.Input | undefined) => number | undefined;
/** A change as an entry is given one: a patch, or a function of the model it starts from. */
export type Change<M> = Patch.Patch | ((model: M) => M);
/** A story of `diagram` starting from `base` (its id `base` unless given). */
export declare const make: <M, E>(diagram: Diagram<M, E>, base: M, options?: EntryOptions & {
    readonly id?: string;
}) => Story<M, E>;
/** A fresh board, inheriting nothing (D2's layer). */
export declare const layer: <M, E>(self: Story<M, E>, id: string, model: M, options?: EntryOptions) => Story<M, E>;
/** A variant of the base, inheriting from it only (D2's scenario). */
export declare const scenario: <M, E>(self: Story<M, E>, id: string, override: Change<M>, options?: EntryOptions) => Story<M, E>;
/** The next step, inheriting from the step before it (D2's step). */
export declare const step: <M, E>(self: Story<M, E>, id: string, change: Change<M>, options?: EntryOptions) => Story<M, E>;
/** The next step, a change of one part of the model the step before it holds. */
export declare const stepAt: <M, E, A>(self: Story<M, E>, id: string, optic: Optic.Optional<M, A>, f: (a: A) => A, options?: EntryOptions) => Story<M, E>;
/** An entry by id. */
export declare const entry: <M, E>(self: Story<M, E>, id: string) => Option.Option<Entry<M>>;
/**
 * Every entry drawn in order, in the look around the draw (`options.look`, else `Look.Current`) under each entry's
 * own override: a scenario's and a step's drawing start from the drawing of the entry it inherits from, so what it
 * leaves alone stays where it was.
 */
export declare const drawAll: <M, E>(self: Story<M, E>, options?: CompileOptions) => Effect.Effect<ReadonlyArray<Drawn<M>>, DrawError | Solver.LayoutError, Text.TextMetrics>;
/** Every entry drawn and the timeline that plays them, with what adding, drawing and the timeline's audit found. */
export declare const compile: <M, E>(self: Story<M, E>, options?: CompileOptions) => Effect.Effect<CompiledStory<M>, DrawError | Solver.LayoutError, Text.TextMetrics>;
