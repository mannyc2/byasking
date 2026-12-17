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
import * as Layout from "@effect-diagram/layout/Layout";
import * as Look from "@effect-diagram/scene/Look";
import * as Visual from "@effect-diagram/scene/Visual";
import * as Array from "effect/Array";
import * as Effect from "effect/Effect";
import { dual } from "effect/Function";
import * as Inspectable from "effect/Inspectable";
import * as Option from "effect/Option";
import { pipeArguments } from "effect/Pipeable";
import * as Predicate from "effect/Predicate";
import * as Record from "effect/Record";
import * as Result from "effect/Result";
import * as Schema from "effect/Schema";
import * as Stream from "effect/Stream";
import * as String from "effect/String";
import { says } from "./internal/kits/draw.js";
import { fromMotion, thesis } from "./internal/run/actor.js";
import { cuts } from "./internal/run/cuts.js";
import { TypeId } from "./internal/run/diagramTypes.js";
import { measureFor, totalWith } from "./internal/run/draw.js";
import * as Network from "./internal/run/network.js";
import * as Parts from "./internal/run/parts.js";
import * as Pipeline from "./internal/run/pipeline.js";
import { typeOf } from "./internal/run/served.js";
export { dragTarget, generate, moves } from "./internal/catalog/target.js";
export { valueSpec } from "./internal/catalog/values.js";
export { thesis } from "./internal/run/actor.js";
export { TypeId } from "./internal/run/diagramTypes.js";
export { draw, DrawError, drawTotal, isDrawable } from "./internal/run/draw.js";
// Types and register live in their own module: a page that never serves types loads no import of Context or Layer
// for them, as an external import Diagram itself made would stay in every bundle that draws.
export { isCodec, register, typeOf, Types, types } from "./internal/run/served.js";
// The streaming forms too: a page that never streams loads no import of Queue for them.
export { prefixes, scenes } from "./internal/run/streams.js";
/** The fields every built-in model has: a title, an accessible description, a look override and layout settings. */
export const fields = {
    title: /*#__PURE__*/ Schema.optionalKey(Schema.String),
    description: /*#__PURE__*/ Schema.optionalKey(Schema.String),
    look: /*#__PURE__*/ Schema.optionalKey(Look.OverrideSchema),
    layout: /*#__PURE__*/ Schema.optionalKey(Layout.Settings)
};
const isTest = /*#__PURE__*/ Schema.is(Part.Test);
const isJson = /*#__PURE__*/ Schema.is(Schema.Json);
/** A typed `select`'s options as the plain `Part.Select` they stand for: a value to equal is an `is` test. */
const selectOf = (type, collection, options) => {
    const given = options?.where ?? {};
    const where = Record.fromEntries(Array.flatMap(Record.toEntries(given), ([field, value]) => isTest(value)
        ? [[field, value]]
        : isJson(value)
            ? [[field, { is: value }]]
            : []));
    return {
        type,
        collection,
        ...(options?.ids === undefined ? {} : { ids: options.ids }),
        ...(options?.class === undefined ? {} : { class: options.class }),
        ...(options?.role === undefined ? {} : { role: options.role }),
        ...(options?.where === undefined ? {} : { where })
    };
};
/** The struct `make` builds: own fields only, so a copy or a spread keeps every member. */
class DiagramImpl extends Inspectable.Class {
    [TypeId] = TypeId;
    schema;
    name;
    drawing;
    forms;
    engines;
    lint;
    describe;
    guide;
    table;
    drag;
    placeless;
    codes;
    catalog;
    collections;
    draws;
    derive;
    styles;
    differ;
    constructor(schema, members) {
        super();
        this.schema = schema;
        this.name = members.name;
        this.drawing = members.drawing;
        this.forms = members.forms;
        this.engines = members.engines;
        this.lint = members.lint;
        this.describe = members.describe;
        this.guide = members.guide;
        this.table = members.table;
        this.drag = members.drag;
        this.placeless = members.placeless;
        this.codes = members.codes;
        this.catalog = members.catalog;
        this.collections = members.collections;
        this.draws = members.draws;
        this.derive = members.derive;
        this.styles = members.styles;
        this.differ = Patch.differ(this);
    }
    part = (collection, id) => ({ collection, id });
    at = (collection, id) => Part.at(this, collection, id);
    select = (collection, options) => selectOf(this.name, collection, options);
    pipe() {
        // oxlint-disable-next-line prefer-rest-params -- Effect's pipeArguments reads the arguments object
        return pipeArguments(this, arguments);
    }
    toJSON() {
        return { _id: "Diagram", name: this.name };
    }
}
/** A frozen diagram of these members, with any field a builder adds (`moving`'s `motion`). */
const build = (schema, members, extra) => Object.freeze(Object.assign(new DiagramImpl(schema, members), extra));
/**
 * A diagram type from its model Schema and its members: the Schema kept as it is (`schema`), the catalog read off it.
 * The Schema first or last: `Diagram.make(Model, options)` or `Model.pipe(Diagram.make(options))`.
 */
export const make = /*#__PURE__*/ dual(2, (schema, options) => {
    const catalog = Part.catalog(schema);
    return build(schema, {
        name: options.name,
        drawing: options.drawing,
        forms: options.forms ?? [],
        engines: options.engines ?? [],
        lint: options.lint ?? [],
        describe: options.describe,
        guide: options.guide,
        table: Option.fromUndefinedOr(options.table),
        drag: Option.fromUndefinedOr(options.drag),
        placeless: options.placeless,
        codes: options.codes ?? [],
        catalog,
        collections: Part.keyings(catalog),
        draws: options.draws,
        derive: options.derive,
        styles: options.styles
    });
});
/**
 * A built-in type as `make` builds it from its parts: the model Schema, its Schema-free `drawable` (`draw.ts`: the
 * drawing, forms, engines and `describe`) and what only the type knows (its guide, and any codes, table or drags).
 * `Diagram.define(Model, drawable, { guide })` is `Diagram.make(Model, { ...drawable, guide })`.
 */
export const define = (schema, drawable, options) => make(schema, { ...drawable, ...options });
/** Whether a value is a diagram type: it carries the type brand (`TypeId`). Total: any value may be asked. */
export const isDiagram = (u) => Predicate.hasProperty(u, TypeId) && u[TypeId] === TypeId;
const first = (args) => isDiagram(args[0]);
/** The type of this name among those served (`Types`), each a type or its Mermaid codec: none when no type has it. */
export const byName = /*#__PURE__*/ dual(2, (served, name) => Array.findFirst(Array.map(served, typeOf), (d) => d.name === name));
/**
 * The type moving on a clock by `motion`, as its `drag` says how it moves under a pointer: a new diagram with the
 * motion attached, which `Diagram.actor` makes an actor of, its facts and services typed from the motion. The type
 * itself is left as it was.
 * @stability unstable
 */
export const moving = /*#__PURE__*/ dual(2, (self, motion) => build(self.schema, self, { motion }));
const checkWith = (self, input, options) => Data.check(self.schema, input, options);
/** Field and reference problems in one round, each with its pointer and fix; past `maxParts` it fails `too-large`. */
export const check = /*#__PURE__*/ dual(first, checkWith);
const problemsWith = (self, input, options) => {
    const { model, problems: found } = Data.problems(self.schema, input, options);
    return model === undefined ? found : [...found, ...Array.flatMap(self.lint, (lint) => lint(model))];
};
/** Every problem in unknown input, warnings included; past `maxParts` it reports `too-large` and checks no further. */
export const problems = /*#__PURE__*/ dual(first, problemsWith);
const salvageWith = (self, input, options) => Data.salvage(self.schema, input, self.guide.example, options);
/**
 * The largest drawable model in unknown input: certain fixes applied (a dangling edge removed, a duplicate id
 * renamed), every problem kept; past `maxParts` it keeps the first `maxParts` parts in document order and reports
 * `too-large`. Agents and editors see the picture and the problems together (d4).
 */
export const salvage = /*#__PURE__*/ dual(first, salvageWith);
/** `useCases` as `use cases`. */
const spoken = (name) => String.toLowerCase(String.replace(name, /(?<=[a-z])(?=[A-Z])/g, " "));
/** Singular form of a collection key: `entities` -> `entity`, `classes` -> `class`, `nodes` -> `node`. */
const singular = (word) => /ies$/.test(word)
    ? String.replace(word, /ies$/, "y")
    : /(ss|sh|ch|x)es$/.test(word)
        ? String.replace(word, /(ss|sh|ch|x)es$/, "$1")
        : /ss$/.test(word)
            ? word
            : String.replace(word, /s$/, "");
/** What `describe` says with no hook: the model's own `description`, else words from the catalog and the labels. */
const said = (catalog, colls, name, model) => {
    const doc = Predicate.isObject(model) ? model : {};
    if (typeof doc["description"] === "string")
        return doc["description"];
    const counts = Array.flatMap(colls, ({ key }) => {
        const n = Part.elementsOf(doc, key).length;
        const one = singular(key);
        return n === 0 ? [] : [[n, spoken(one), spoken(key)]];
    });
    const lead = Option.orElse(Array.findFirst(catalog.collections, (c) => c.role === "node"), () => Array.head(catalog.collections));
    const items = Option.match(lead, {
        onNone: () => [],
        onSome: (c) => {
            const elements = Part.elementsOf(doc, c.key);
            const keying = Option.getOrElse(Array.findFirst(colls, (k) => k.key === c.key), () => c);
            return Array.flatMap(Part.keysOf(elements, keying), (id, i) => {
                const label = c.label ? Part.valueAt(elements[i], [c.label]) : undefined;
                return typeof label === "string" && label !== "" ? [label] : String.startsWith(id, "#") ? [] : [id];
            });
        }
    });
    const title = doc["title"];
    return says({
        title: typeof title === "string" ? title : undefined,
        kind: `${spoken(name)} diagram`,
        counts,
        detail: counts.length === 0 ? " with no parts" : "",
        items
    });
};
const describeWith = (self, model) => self.describe === undefined || typeof Part.valueAt(model, ["description"]) === "string"
    ? said(self.catalog, self.collections, self.name, model)
    : self.describe(model);
/**
 * Plain-language description (alt text, an agent's summary): the model's own `description`, as each built-in drawing
 * writes it, else the type's hook, else one from the catalog and the labels: the title, each collection's count, and
 * the labels of the first four parts of its first node collection.
 */
export const describe = /*#__PURE__*/ dual(2, describeWith);
const drawUnknownWith = (self, input, options) => Effect.gen(function* () {
    const budget = yield* Kernel.Budget;
    const { model, problems } = yield* Effect.withSpan(Effect.sync(() => salvageWith(self, input, { budget })), "effect-diagram/check");
    const drawn = yield* totalWith(self, model, options);
    return { ...drawn, problems: [...problems, ...drawn.problems] };
});
/** Salvages unknown input within `Kernel.Budget`, then draws it; the problems include what salvage did. */
export const drawUnknown = /*#__PURE__*/ dual(first, drawUnknownWith);
export function actor(self, options) {
    return self.motion === undefined ? fromMotion(self, thesis(self), options) : fromMotion(self, self.motion, options);
}
const atWidthsWith = (self, model, widths, options) => Stream.mapEffect(widths, (width) => totalWith(self, model, { ...options, width }));
/** One drawing per width of a resizing box, re-formed rather than shrunk. */
export const atWidths = /*#__PURE__*/ dual(first, atWidthsWith);
const responsiveWith = (self, model, options) => Effect.gen(function* () {
    const { max, min, ...rest } = options;
    const look = rest.look ?? (yield* Look.Current);
    const measure = yield* measureFor(look);
    const engines = Record.values((yield* Layout.Engines).engines);
    const p = Pipeline.prepare(self, model, { ...rest, look, measure, engines });
    const units = Kernel.limits().maxUnits;
    const fitted = new Map();
    const same = p.previous === undefined && !Array.some(engines, Layout.isEffectEngine) &&
        Math.max(11, p.minText) === 12 &&
        Kernel.limits(yield* Kernel.Budget).maxUnits >= units;
    const formAt = (w) => fitted.set(w, Pipeline.fit(self, model, p, w).step(units)).get(w)?.scene.fit.form ?? "";
    return yield* Effect.forEach(cuts(formAt, { min, max }), ({ from }) => {
        const shot = same && from <= (p.look.metrics.maxWidth[self.name] ?? Infinity) ? fitted.get(from) : undefined;
        const drawn = shot === undefined ? totalWith(self, model, { ...rest, width: from }) : Effect.catchDefect(Effect.sync(() => Pipeline.finish(self, model, p, shot)), (e) => Effect.succeed(Pipeline.failed(self.name, model, from, "omitted", e)));
        return Effect.map(drawn, (drawn) => ({ from, drawn }));
    }, { concurrency: 1 });
});
/**
 * One drawing per form range in `[min, max]`, for `Svg.responsive` (boundaries found by bisection). A range's drawing
 * is the scene the bisection fitted at its first width, painted, where `draw` there would fit the same way: with no
 * last scene, no engine that waits, the 12 px floor, no type's cap below the width and the default units; else it
 * is drawn again.
 */
export const responsive = /*#__PURE__*/ dual(3, responsiveWith);
/** The JSON Schema an LLM writes models against (draft 2020-12), from the model Schema and its annotations. */
export const toJsonSchema = (self) => Schema.toJsonSchemaDocument(self.schema);
/**
 * Draws any model from its catalog alone: node parts as boxes, edge parts as lines, parents as nesting. It is the
 * drawing for a type with none of its own, `Diagram.make(Model, { name, drawing: Diagram.network(Part.catalog(Model)),
 * guide })`: a part of an edge collection with both ends is a line between the parts they name, every other part a box
 * with its label, and a part whose `parent` ref names another sits inside it, framed with a caption. The graph kit
 * draws it, as it draws flowcharts: the type's engines and the author's layout rules, the look's cards, heads and
 * halos. A line whose end names no part, and a parent that names none, are `omitted`. Its scene says what `describe`
 * says of a type named `network`.
 */
export const network = (catalog) => {
    const colls = Part.keyings(catalog);
    return (model, env) => Network.draw(catalog, model, env, said(catalog, colls, "network", model));
};
const toVisualWith = (self, model, env) => {
    const { engines, look, measure, previous, width } = env;
    const p = Pipeline.prepare(self, model, { look, measure, engines, width, previous });
    const units = Kernel.limits().maxUnits;
    const fitted = Pipeline.fit(self, model, p).step(units);
    const { drawn, visual } = fitted === undefined
        ? { drawn: Pipeline.failed(self.name, model, width, "too-large", units), visual: undefined }
        : Pipeline.finishWith(self, model, p, fitted);
    const { scene } = drawn;
    const solved = Array.some([...self.engines, ...engines], (e) => e.name === scene.engine);
    return visual ?? Parts.partsOf(scene, solved ? scene.engine : undefined);
};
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
export const toVisual = /*#__PURE__*/ dual(3, toVisualWith);
