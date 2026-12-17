/**
 * `Story`'s implementation: building a story (each entry's model worked out as it is added, by its kind's rule),
 * drawing every entry in order (a scenario seeded from the base's drawing, a step from the one before), and compiling
 * the drawings into one `Motion.Timeline`.
 */
import * as Patch from "@effect-diagram/doc/Patch";
import * as Problem from "@effect-diagram/doc/Problem";
import * as Motion from "@effect-diagram/motion/Motion";
import * as Look from "@effect-diagram/scene/Look";
import * as Units from "@effect-diagram/scene/Units";
import * as Array from "effect/Array";
import * as Effect from "effect/Effect";
import * as Inspectable from "effect/Inspectable";
import * as Option from "effect/Option";
import { pipeArguments } from "effect/Pipeable";
import * as Predicate from "effect/Predicate";
import * as Result from "effect/Result";
import { drawWith } from "./draw.js";
import { TypeId } from "./storyTypes.js";
/** A story's rest between entries unless it is given one, in ms. */
export const HOLD = 600;
/** The struct a story is: own fields only, so a copy or a spread keeps every member. */
class StoryImpl extends Inspectable.Class {
    [TypeId] = TypeId;
    diagram;
    entries;
    constructor(diagram, entries) {
        super();
        this.diagram = diagram;
        this.entries = entries;
    }
    pipe() {
        // oxlint-disable-next-line prefer-rest-params -- Effect's pipeArguments reads the arguments object
        return pipeArguments(this, arguments);
    }
    toJSON() {
        return { _id: "Story", diagram: this.diagram.name, entries: Array.map(this.entries, (e) => `${e.kind}:${e.id}`) };
    }
}
const frozen = (diagram, entries) => Object.freeze(new StoryImpl(diagram, entries));
/** Whether a value is a story: it carries the story brand. Total: any value may be asked. */
export const isStory = (u) => Predicate.hasProperty(u, TypeId) && u[TypeId] === TypeId;
/** A duration in ms, or none for one not given or not a finite length. */
export const msOf = (input) => input === undefined ? undefined : Result.getOrUndefined(Units.millis(input, "offset"));
/** The problems a failed patch says. */
const problemsOf = (e) => e.reason._tag === "TooLarge"
    ? [Problem.make("too-large", "", `the patch makes the model too large: ${e.reason.limit} past ${e.reason.max}`)]
    : e.reason.problems;
/** The model a change gives, and what went wrong: a patch that does not apply leaves `model` as it was. */
const changed = (diagram, model, change) => Predicate.isFunction(change)
    ? { model: change(model), problems: [] }
    : Result.match(Patch.apply(diagram)(model, change), {
        onSuccess: (next) => ({ model: next, problems: [] }),
        onFailure: (e) => ({ model, problems: problemsOf(e) })
    });
const entryOf = (id, kind, model, from, patch, problems, options) => ({
    id,
    kind,
    model,
    from,
    patch,
    look: options?.look,
    transition: options?.transition,
    holdMs: msOf(options?.hold),
    problems
});
/** A story of `diagram` starting from `base` (its id `base` unless given). */
export const make = (diagram, base, options) => frozen(diagram, [entryOf(options?.id ?? "base", "base", base, undefined, Patch.empty, [], options)]);
/** The story's base entry: its first. */
const baseOf = (self) => Array.headNonEmpty(self.entries);
/** The step a new step inherits from: the last step, or the base when there is none yet. */
const lastStep = (self) => Option.getOrElse(Array.findLast(self.entries, (e) => e.kind === "step"), () => baseOf(self));
const added = (self, entry) => frozen(self.diagram, [
    ...self.entries,
    Array.some(self.entries, (e) => e.id === entry.id)
        ? {
            ...entry,
            problems: [
                ...entry.problems,
                Problem.make("duplicate-id", "", `the id "${entry.id}" is already an earlier entry's: Story.entry finds that one, and a label names each`)
            ]
        }
        : entry
]);
/** An entry from `parent` by `change`, its patch diffed from the parent's model. */
const inherited = (self, parent, id, kind, change, options) => {
    const next = changed(self.diagram, parent.model, change);
    const patch = Predicate.isFunction(change) ? self.diagram.differ.diff(parent.model, next.model) : change;
    return added(self, entryOf(id, kind, next.model, parent.id, next.problems.length > 0 ? [] : patch, next.problems, options));
};
/** A fresh board, inheriting nothing (D2's layer). */
export const layer = (self, id, model, options) => added(self, entryOf(id, "layer", model, undefined, Patch.empty, [], options));
/** A variant of the base, inheriting from it only (D2's scenario). */
export const scenario = (self, id, override, options) => inherited(self, baseOf(self), id, "scenario", override, options);
/** The next step, inheriting from the step before it (D2's step). */
export const step = (self, id, change, options) => inherited(self, lastStep(self), id, "step", change, options);
/** The next step, a change of one part of the model the step before it holds. */
export const stepAt = (self, id, optic, f, options) => step(self, id, optic.modify(f), options);
/** An entry by id. */
export const entry = (self, id) => Array.findFirst(self.entries, (e) => e.id === id);
/**
 * Every entry drawn in order, in the look around the draw (`options.look`, else `Look.Current`) under each entry's
 * own override: a scenario's and a step's drawing start from the drawing of the entry it inherits from, so what it
 * leaves alone stays where it was.
 */
export const drawAll = (self, options) => Effect.gen(function* () {
    const look = options?.look ?? (yield* Look.Current);
    const drawn = new Map();
    const out = [];
    for (const e of self.entries) {
        const previous = e.from === undefined ? undefined : drawn.get(e.from)?.prepared;
        const d = yield* drawWith(self.diagram, e.model, {
            ...options,
            look: e.look === undefined ? look : Look.merge(look, e.look),
            previous
        });
        drawn.set(e.id, d);
        out.push(d);
    }
    return out;
});
/** The drawings on one timeline: a label at each entry's id, its scene moving in, then its rest. */
const timelineOf = (entries, drawn, hold) => Array.reduce(Array.zip(entries, drawn), Motion.empty, (tl, [e, d], i) => {
    const shown = Motion.add(Motion.label(tl, e.id), Motion.show(d.scene, i === 0 || e.transition === undefined ? {} : { transition: e.transition }));
    const rest = e.holdMs ?? hold;
    return rest > 0 ? Motion.add(shown, Motion.hold(rest)) : shown;
});
const key = (p) => `${p.code} ${p.at} ${p.message}`;
/** Every entry drawn and the timeline that plays them, with what adding, drawing and the timeline's audit found. */
export const compile = (self, options) => Effect.map(drawAll(self, options), (drawn) => {
    const timeline = timelineOf(self.entries, drawn, msOf(options?.hold) ?? HOLD);
    const found = [
        ...Array.flatMap(self.entries, (e) => e.problems),
        ...Array.flatMap(drawn, (d) => d.problems)
    ];
    const problems = Array.dedupeWith(found, (a, b) => key(a) === key(b));
    return {
        ids: Array.map(self.entries, (e) => e.id),
        drawn,
        timeline,
        prepared: Array.map(drawn, (d) => d.prepared),
        scenes: Array.map(drawn, (d) => d.scene),
        problems,
        audit: Motion.audit(timeline, options?.minText === undefined ? {} : { minText: options.minText })
    };
});
