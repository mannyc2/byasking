/**
 * A diagram type is an immutable struct: its model Schema (`schema`, never changed) beside what `Diagram.make` builds
 * from it: the type's name, drawing, forms, engines, catalog and guide, and the typed ways into its models (`part`,
 * `at`, `select`, `differ`). Every Schema API takes `schema` as it is: decode, encode, `is`, JSON Schema, Standard
 * Schema, optics, nesting in another Schema. A diagram is no Schema itself, so no Schema combinator is handed one by
 * mistake, and no copy of one loses what was attached to it. A diagram pipes (`Flowchart.pipe(Diagram.draw(model))`)
 * and inspects as its name.
 *
 * Drawing is total: a reference that resolves to nothing is skipped and reported, never thrown, so drafts,
 * salvaged input and streamed prefixes all draw (the `drawTotal` law holds every type to it). There is no branded
 * "checked" model type.
 *
 * One pipeline, run by Effect: `draw` runs the stages as spans (measure, layout, fit, paint), drives layout in slices,
 * measures with `TextMetrics` and runs engines that wait. It takes a `Drawable`, the Schema-free members a type's
 * `draw` module exports, so a page that draws typed models never loads Schema. Past the budget a draw fails with a
 * typed `DrawError`; a drawing that throws is a defect, and `drawTotal` and `drawUnknown` turn either into a scene
 * that says so. The library is for programs that run Effect (U-effect-only), so there is no door without a runtime;
 * Effect is used where it adds something (U-effect-value): the stages' inner loops stay plain, and so do the pure
 * functions (`check`, `problems`, `salvage`). Every operation takes the diagram first or last
 * (`Diagram.check(Flowchart, input)` or `Flowchart.pipe(Diagram.check(input))`).
 *
 * A diagram compiles through the public `Visual` API too: `toVisual` is its drawing as a visual, which
 * `Visual.compile` turns into the scene `draw` draws. `dragTarget` is the bridge from a type's catalog to a drag
 * (contract C2): the catalog's drags (`generate`, `moves`, `valueSpec`) with a type's and a page's own over them.
 *
 * @since 1.0.0
 */
import * as Data from "@effect-diagram/doc/Data";
import * as Kernel from "@effect-diagram/doc/Kernel";
import * as Part from "@effect-diagram/doc/Part";
import * as Patch from "@effect-diagram/doc/Patch";
import type * as Problem from "@effect-diagram/doc/Problem";
import * as Layout from "@effect-diagram/layout/Layout";
import type * as Script from "@effect-diagram/motion/Script";
import * as Look from "@effect-diagram/scene/Look";
import * as Visual from "@effect-diagram/scene/Visual";
import type * as Text from "@effect-diagram/text/Text";
import * as Effect from "effect/Effect";
import type * as JsonSchema from "effect/JsonSchema";
import * as Option from "effect/Option";
import * as Result from "effect/Result";
import * as Schema from "effect/Schema";
import * as Stream from "effect/Stream";
import type * as Fit from "./Fit.js";
import type { Override, Placeless } from "./internal/catalog/catalogTypes.js";
import { type Motion, type Moving } from "./internal/run/actor.js";
import { type Any, type Diagram, type Drawable, type DrawEnv, type Drawing, type Drawn, type DrawOptions, type Guide, type Lint } from "./internal/run/diagramTypes.js";
import { type Served } from "./internal/run/served.js";
export type { Choice, DragTarget, Generated, Gesture, Join, Override, Placeless, Played, ValueAxis } from "./internal/catalog/catalogTypes.js";
export { dragTarget, generate, moves } from "./internal/catalog/target.js";
export type { DragTargetOptions } from "./internal/catalog/target.js";
export { valueSpec } from "./internal/catalog/values.js";
export { thesis } from "./internal/run/actor.js";
export type { Motion, Moving } from "./internal/run/actor.js";
export { TypeId } from "./internal/run/diagramTypes.js";
export type { Any, Diagram, Drawable, DrawEnv, Drawing, Drawn, DrawOptions, Guide, Lint, Members, Picture, SelectOptions } from "./internal/run/diagramTypes.js";
export { draw, DrawError, drawTotal, isDrawable } from "./internal/run/draw.js";
export { isCodec, register, typeOf, Types, types } from "./internal/run/served.js";
export type { AnyCodec, Served } from "./internal/run/served.js";
export { prefixes, scenes } from "./internal/run/streams.js";
/** The fields every built-in model has: a title, an accessible description, a look override and layout settings. */
export declare const fields: {
    title: Schema.optionalKey<Schema.String>;
    description: Schema.optionalKey<Schema.String>;
    look: Schema.optionalKey<Schema.Codec<Look.Override, unknown, never, never>>;
    layout: Schema.optionalKey<Schema.Codec<Layout.Settings, Layout.Settings, never, never>>;
};
/** What `make` needs besides the Schema. */
export interface Options<M> {
    readonly name: string;
    readonly drawing: Drawing<M>;
    /** Widest first; the last should be the family's rail. Absent: one form, "as-is". */
    readonly forms?: ReadonlyArray<Fit.Form<M>> | undefined;
    /** The engines this type can run, first is the default. Absent for types that place with tracks and scales. */
    readonly engines?: ReadonlyArray<Layout.Engine> | undefined;
    readonly lint?: ReadonlyArray<Lint<M>> | undefined;
    readonly describe?: ((model: M) => string) | undefined;
    readonly guide: Guide<M>;
    /** How a table maps onto the model; absent, columns map onto the first collection's fields by header. */
    readonly table?: Data.Table | undefined;
    /** The type's own drags over the generated ones (`generate`); absent, the generated `all`. */
    readonly drag?: Override<M> | undefined;
    /** The moves its drawing gives a part no place in, never generated; absent, every move has one. */
    readonly placeless?: Placeless<M> | undefined;
    /** The codes of the problems the type raises beyond the built-in ones, namespaced by its name: `sankey/cycle`. */
    readonly codes?: ReadonlyArray<Problem.TypeCodeInfo> | undefined;
    /** The rule fields its drawing honours itself (`Drawable.draws`). */
    readonly draws?: Drawable<M>["draws"];
    /** The model as look rules see it, with fields its drawing derives for them to test (`Drawable.derive`). */
    readonly derive?: ((model: M) => M) | undefined;
    /** The type's own style for some parts, under the look's rules (`Drawable.styles`). */
    readonly styles?: Drawable<M>["styles"];
}
/**
 * A diagram type from its model Schema and its members: the Schema kept as it is (`schema`), the catalog read off it.
 * The Schema first or last: `Diagram.make(Model, options)` or `Model.pipe(Diagram.make(options))`.
 */
export declare const make: {
    <M>(options: Options<M>): <E>(schema: Schema.Codec<M, E>) => Diagram<M, E>;
    <M, E>(schema: Schema.Codec<M, E>, options: Options<NoInfer<M>>): Diagram<M, E>;
};
/**
 * A built-in type as `make` builds it from its parts: the model Schema, its Schema-free `drawable` (`draw.ts`: the
 * drawing, forms, engines and `describe`) and what only the type knows (its guide, and any codes, table or drags).
 * `Diagram.define(Model, drawable, { guide })` is `Diagram.make(Model, { ...drawable, guide })`.
 */
export declare const define: <M, E>(schema: Schema.Codec<M, E>, drawable: Drawable<NoInfer<M>>, options: Omit<Options<NoInfer<M>>, keyof Drawable<M>> & Partial<Options<NoInfer<M>>>) => Diagram<M, E>;
/** Whether a value is a diagram type: it carries the type brand (`TypeId`). Total: any value may be asked. */
export declare const isDiagram: (u: unknown) => u is Any;
/** The type of this name among those served (`Types`), each a type or its Mermaid codec: none when no type has it. */
export declare const byName: {
    (name: string): (served: ReadonlyArray<Served>) => Option.Option<Any>;
    (served: ReadonlyArray<Served>, name: string): Option.Option<Any>;
};
/**
 * The type moving on a clock by `motion`, as its `drag` says how it moves under a pointer: a new diagram with the
 * motion attached, which `Diagram.actor` makes an actor of, its facts and services typed from the motion. The type
 * itself is left as it was.
 * @stability unstable
 */
export declare const moving: {
    <M, F, R>(motion: Motion<M, F, R>): <E>(self: Diagram<M, E>) => Diagram<M, E> & Moving<M, F, R>;
    <M, E, F, R>(self: Diagram<M, E>, motion: Motion<NoInfer<M>, F, R>): Diagram<M, E> & Moving<M, F, R>;
};
/** Field and reference problems in one round, each with its pointer and fix; past `maxParts` it fails `too-large`. */
export declare const check: {
    (input: unknown, options?: {
        readonly budget?: Partial<Kernel.Limits> | undefined;
    }): <M, E>(self: Diagram<M, E>) => Result.Result<M, Problem.DiagramError>;
    <M, E>(self: Diagram<M, E>, input: unknown, options?: {
        readonly budget?: Partial<Kernel.Limits> | undefined;
    }): Result.Result<M, Problem.DiagramError>;
};
/** Every problem in unknown input, warnings included; past `maxParts` it reports `too-large` and checks no further. */
export declare const problems: {
    (input: unknown, options?: {
        readonly budget?: Partial<Kernel.Limits> | undefined;
    }): <M, E>(self: Diagram<M, E>) => ReadonlyArray<Problem.Problem>;
    <M, E>(self: Diagram<M, E>, input: unknown, options?: {
        readonly budget?: Partial<Kernel.Limits> | undefined;
    }): ReadonlyArray<Problem.Problem>;
};
/**
 * The largest drawable model in unknown input: certain fixes applied (a dangling edge removed, a duplicate id
 * renamed), every problem kept; past `maxParts` it keeps the first `maxParts` parts in document order and reports
 * `too-large`. Agents and editors see the picture and the problems together (d4).
 */
export declare const salvage: {
    (input: unknown, options?: {
        readonly budget?: Partial<Kernel.Limits> | undefined;
    }): <M, E>(self: Diagram<M, E>) => {
        readonly model: M;
        readonly applied: Patch.Patch;
        readonly problems: ReadonlyArray<Problem.Problem>;
    };
    <M, E>(self: Diagram<M, E>, input: unknown, options?: {
        readonly budget?: Partial<Kernel.Limits> | undefined;
    }): {
        readonly model: M;
        readonly applied: Patch.Patch;
        readonly problems: ReadonlyArray<Problem.Problem>;
    };
};
/**
 * Plain-language description (alt text, an agent's summary): the model's own `description`, as each built-in drawing
 * writes it, else the type's hook, else one from the catalog and the labels: the title, each collection's count, and
 * the labels of the first four parts of its first node collection.
 */
export declare const describe: {
    <M>(model: M): <E>(self: Diagram<M, E>) => string;
    <M, E>(self: Diagram<M, E>, model: M): string;
};
/** Salvages unknown input within `Kernel.Budget`, then draws it; the problems include what salvage did. */
export declare const drawUnknown: {
    (input: unknown, options?: DrawOptions): <M, E>(self: Diagram<M, E>) => Effect.Effect<Drawn<M>, never, Text.TextMetrics>;
    <M, E>(self: Diagram<M, E>, input: unknown, options?: DrawOptions): Effect.Effect<Drawn<M>, never, Text.TextMetrics>;
};
/**
 * Any diagram type as a script's actor (`Script.plan`): its Schema, its drawing and its `motion`. A type with no
 * `motion` moves by the thesis's blend: its facts are patches to its model (`Patched`), and each change draws both
 * models once and blends their marks, as `Transition.between` does. `options` are its drawings': a page's look, the
 * width it draws at.
 * @stability unstable
 */
export declare function actor<M, E, F, R>(self: Diagram<M, E> & Moving<M, F, R>, options?: DrawOptions): Script.Actor<M, F, R | Text.TextMetrics>;
export declare function actor<M, E>(self: Diagram<M, E>, options?: DrawOptions): Script.Actor<M, Script.Fact, Text.TextMetrics>;
/** One drawing per width of a resizing box, re-formed rather than shrunk. */
export declare const atWidths: {
    <M, Err, R>(model: M, widths: Stream.Stream<number, Err, R>, options?: DrawOptions): <E>(self: Diagram<M, E>) => Stream.Stream<Drawn<M>, Err, R | Text.TextMetrics>;
    <M, E, Err, R>(self: Diagram<M, E>, model: M, widths: Stream.Stream<number, Err, R>, options?: DrawOptions): Stream.Stream<Drawn<M>, Err, R | Text.TextMetrics>;
};
/**
 * One drawing per form range in `[min, max]`, for `Svg.responsive` (boundaries found by bisection). A range's drawing
 * is the scene the bisection fitted at its first width, painted, where `draw` there would fit the same way: with no
 * last scene, no engine that waits, the 12 px floor, no type's cap below the width and the default units; else it
 * is drawn again.
 */
export declare const responsive: {
    <M>(model: M, options: DrawOptions & {
        readonly min: number;
        readonly max: number;
    }): <E>(self: Diagram<M, E>) => Effect.Effect<ReadonlyArray<{
        readonly from: number;
        readonly drawn: Drawn<M>;
    }>, never, Text.TextMetrics>;
    <M, E>(self: Diagram<M, E>, model: M, options: DrawOptions & {
        readonly min: number;
        readonly max: number;
    }): Effect.Effect<ReadonlyArray<{
        readonly from: number;
        readonly drawn: Drawn<M>;
    }>, never, Text.TextMetrics>;
};
/** The JSON Schema an LLM writes models against (draft 2020-12), from the model Schema and its annotations. */
export declare const toJsonSchema: <M, E>(self: Diagram<M, E>) => JsonSchema.Document<"draft-2020-12">;
/**
 * Draws any model from its catalog alone: node parts as boxes, edge parts as lines, parents as nesting. It is the
 * drawing for a type with none of its own, `Diagram.make(Model, { name, drawing: Diagram.network(Part.catalog(Model)),
 * guide })`: a part of an edge collection with both ends is a line between the parts they name, every other part a box
 * with its label, and a part whose `parent` ref names another sits inside it, framed with a caption. The graph kit
 * draws it, as it draws flowcharts: the type's engines and the author's layout rules, the look's cards, heads and
 * halos. A line whose end names no part, and a parent that names none, are `omitted`. Its scene says what `describe`
 * says of a type named `network`.
 */
export declare const network: (catalog: Part.Catalog) => Drawing<unknown>;
/**
 * A model drawn as a public `Visual`: what `Visual.compile` (or `prepare` and `evaluate`) turns into the scene
 * `draw` draws with the same look, measure and engines, so a diagram composes with any visual. It reads `env`'s
 * look, measure (a `Text.TextMetrics` prepared for the look's font), plain engines, width and last scene; an engine
 * that waits is left out, as `responsive` leaves it, and past the default units the visual draws nothing and says
 * `too-large`. A type whose drawing gives a visual gives that visual, under its painted scene emptied of marks. Any
 * other drawing comes taken apart by part: each run of marks drawing one model part a scene leaf bound to
 * the part's key (`Visual.ref("nodes/a")` reaches it), placed on a canvas behind the drawing emptied of marks, the canvas
 * naming the layout engine that placed them when one did; it compiles back to the drawing exactly.
 */
export declare const toVisual: {
    <M>(model: M, env: Pick<DrawEnv, "look" | "measure" | "engines"> & Partial<Pick<DrawEnv, "width" | "previous">>): (self: Drawable<M>) => Visual.Visual<"sync">;
    <M>(self: Drawable<M>, model: M, env: Pick<DrawEnv, "look" | "measure" | "engines"> & Partial<Pick<DrawEnv, "width" | "previous">>): Visual.Visual<"sync">;
};
