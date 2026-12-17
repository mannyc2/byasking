/**
 * A storyboard of one diagram type, with D2's three inheritance rules kept apart:
 *
 * - `layer(id, model)`: a fresh board that inherits nothing.
 * - `scenario(id, override)`: a variant of the base, inheriting from the base only, never from another scenario.
 * - `step(id, change)` and `stepAt(id, optic, f)`: the next beat, inheriting from the step before it (the first step
 *   from the base), its drawing starting from that step's, so what a change leaves alone stays where it was.
 *
 * A change is a `Patch` or a function of the model it starts from; each entry's model is worked out as it is added,
 * and its patch kept (a function's diffed by the diagram's `differ`), so a story is data too (`toSpec`, `SpecSchema`)
 * for an agent to write and a file to keep. A story compiles only through the public `Diagram`, `Visual` and
 * `Motion` APIs: `compile` draws every entry and plays them in order on one `Motion.Timeline`, a label at each
 * entry's id, so a story films, plays and audits as any timeline does. Every operation takes the story first or last
 * (`Story.step(story, "two", change)` or `story.pipe(Story.step("two", change))`).
 *
 * ```ts
 * const story = Story.make(Flowchart, model).pipe(
 *   Story.step("review", (m) => ({ ...m, nodes: [...m.nodes, { id: "review" }] })),
 *   Story.scenario("rejected", [{ op: "add", path: "/nodes/-", value: { id: "rejected" } }]),
 *   Story.layer("legend", legend)
 * )
 * const { timeline, problems } = yield* Story.compile(story)
 * ```
 *
 * @stability unstable
 * @since 1.0.0
 */
import type * as Patch from "@effect-diagram/doc/Patch";
import type * as Problem from "@effect-diagram/doc/Problem";
import type * as Solver from "@effect-diagram/scene/Solver";
import type * as Text from "@effect-diagram/text/Text";
import type * as Effect from "effect/Effect";
import type * as Optic from "effect/Optic";
import type * as Option from "effect/Option";
import type * as Result from "effect/Result";
import type { Diagram, Drawn } from "./internal/run/diagramTypes.js";
import type { DrawError } from "./internal/run/draw.js";
import type { Change } from "./internal/run/story.js";
import * as Specs from "./internal/run/storySpec.js";
import type { CompiledStory, CompileOptions, Entry, EntryOptions, Story } from "./internal/run/storyTypes.js";
export type { Change } from "./internal/run/story.js";
export { EntrySpec, SpecSchema } from "./internal/run/storySpec.js";
export type { Spec } from "./internal/run/storySpec.js";
export { TypeId } from "./internal/run/storyTypes.js";
export type { CompiledStory, CompileOptions, Entry, EntryOptions, Kind, Story } from "./internal/run/storyTypes.js";
/** A story's rest between entries unless it is given one: 600 ms. */
export declare const HOLD: number;
/** Whether a value is a story: it carries the story brand (`TypeId`). Total: any value may be asked. */
export declare const isStory: (u: unknown) => u is Story<unknown, unknown>;
/** A story of `diagram` starting from `base`, the entry every scenario inherits from (its id `base` unless given). */
export declare const make: <M, E>(diagram: Diagram<M, E>, base: M, options?: EntryOptions & {
    readonly id?: string;
}) => Story<M, E>;
/** A fresh board of the story's type, inheriting nothing (D2's layer). */
export declare const layer: {
    <M>(id: string, model: M, options?: EntryOptions): <E>(self: Story<M, E>) => Story<M, E>;
    <M, E>(self: Story<M, E>, id: string, model: M, options?: EntryOptions): Story<M, E>;
};
/**
 * A variant of the base, inheriting from it only (D2's scenario): `override` is a patch or a function of the base's
 * model. A patch that does not apply leaves the base's model, and the entry says why (`Entry.problems`).
 */
export declare const scenario: {
    (id: string, override: Patch.Patch, options?: EntryOptions): <M, E>(self: Story<M, E>) => Story<M, E>;
    <M>(id: string, override: (base: M) => M, options?: EntryOptions): <E>(self: Story<M, E>) => Story<M, E>;
    <M, E>(self: Story<M, E>, id: string, override: Change<M>, options?: EntryOptions): Story<M, E>;
};
/**
 * The next beat, inheriting from the step before it, the first from the base (D2's step): `change` is a patch or a
 * function of that step's model. A patch that does not apply leaves that model, and the entry says why.
 */
export declare const step: {
    (id: string, change: Patch.Patch, options?: EntryOptions): <M, E>(self: Story<M, E>) => Story<M, E>;
    <M>(id: string, change: (previous: M) => M, options?: EntryOptions): <E>(self: Story<M, E>) => Story<M, E>;
    <M, E>(self: Story<M, E>, id: string, change: Change<M>, options?: EntryOptions): Story<M, E>;
};
/**
 * The next beat as a change of one part (`optic`, as `diagram.at` gives one) of the model the step before it holds;
 * a part the optic does not find leaves the model as it was.
 */
export declare const stepAt: {
    <M, A>(id: string, optic: Optic.Optional<M, A>, f: (a: A) => A, options?: EntryOptions): <E>(self: Story<M, E>) => Story<M, E>;
    <M, E, A>(self: Story<M, E>, id: string, optic: Optic.Optional<M, A>, f: (a: A) => A, options?: EntryOptions): Story<M, E>;
};
/** An entry by its id. */
export declare const entry: {
    (id: string): <M, E>(self: Story<M, E>) => Option.Option<Entry<M>>;
    <M, E>(self: Story<M, E>, id: string): Option.Option<Entry<M>>;
};
/**
 * Every entry drawn in order, in the look around the draw under each entry's own override: a scenario's and a step's
 * drawing start from the drawing of the entry it inherits from.
 */
export declare const drawAll: {
    (options?: CompileOptions): <M, E>(self: Story<M, E>) => Effect.Effect<ReadonlyArray<Drawn<M>>, DrawError | Solver.LayoutError, Text.TextMetrics>;
    <M, E>(self: Story<M, E>, options?: CompileOptions): Effect.Effect<ReadonlyArray<Drawn<M>>, DrawError | Solver.LayoutError, Text.TextMetrics>;
};
/**
 * Every entry drawn and played in order on one `Motion.Timeline` (a label at each entry's id, its scene moving in by
 * its transition, then its rest), with what adding, drawing and the timeline's audit found.
 */
export declare const compile: {
    (options?: CompileOptions): <M, E>(self: Story<M, E>) => Effect.Effect<CompiledStory<M>, DrawError | Solver.LayoutError, Text.TextMetrics>;
    <M, E>(self: Story<M, E>, options?: CompileOptions): Effect.Effect<CompiledStory<M>, DrawError | Solver.LayoutError, Text.TextMetrics>;
};
/** The story as data (`SpecSchema`): the base's model, a layer's model, a scenario's and a step's patch. */
export declare const toSpec: <M, E>(self: Story<M, E>) => Specs.Spec;
/**
 * A story from its data: the base's and every layer's model checked through the diagram (the first that fails fails
 * it), each scenario's and step's patch applied as `scenario` and `step` apply one.
 */
export declare const fromSpec: {
    (spec: Specs.Spec): <M, E>(diagram: Diagram<M, E>) => Result.Result<Story<M, E>, Problem.DiagramError>;
    <M, E>(diagram: Diagram<M, E>, spec: Specs.Spec): Result.Result<Story<M, E>, Problem.DiagramError>;
};
