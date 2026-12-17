/**
 * Scripts as data: facts on times, on narrated words, or after the fact before. A script decodes from JSON against an
 * actor's facts, each issue a Problem at its path, and plans into a line. The public `Script` re-exports these.
 */
import * as Data from "@effect-diagram/doc/Data";
import * as Array from "effect/Array";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import { dual } from "effect/Function";
import * as Hash from "effect/Hash";
import * as Metric from "effect/Metric";
import * as Pipeable from "effect/Pipeable";
import * as Predicate from "effect/Predicate";
import * as Result from "effect/Result";
import * as Schema from "effect/Schema";
import * as Lines from "./line.js";
import { fold } from "./plan.js";
class ScriptImpl extends Pipeable.Class {
    entries;
    constructor(entries) {
        super();
        this.entries = entries;
    }
}
/** A script of these entries, in order: its facts are any of theirs. */
export const make = (entries) => new ScriptImpl(Array.fromIterable(entries));
/** A fact on a time: a number is milliseconds. */
export const at = (time, fact) => ({ at: Duration.fromInputUnsafe(time), fact });
/** A fact after the one before it, once that change is done and its state has held for the actor's least hold. */
export const after = (fact) => ({ fact });
/** A fact on a word of the narration: the time the narration says the word. */
export const onWord = (word, fact) => ({ word, fact });
/** One entry as JSON: `at` in ms, or `word`, or neither. */
export const entrySchema = (facts) => Schema.Struct({
    at: Schema.optionalKey(Schema.DurationFromMillis),
    word: Schema.optionalKey(Schema.String),
    fact: facts
});
/** A script as JSON: its entries. */
export const schema = (facts) => Schema.Struct({ entries: Schema.Array(entrySchema(facts)) });
/** A script read from JSON against the facts an actor understands, or every Problem in it, each at its path. */
export const decode = (facts) => {
    const whole = schema(facts);
    return (json) => {
        const found = Data.problems(whole, json);
        return found.model === undefined
            ? Result.fail(found.problems)
            : Result.succeed(make(found.model.entries));
    };
};
/** How many Problems plans have found, by code. */
export const problemCount = /*#__PURE__*/ Metric.frequency("effect-diagram/Script/problems", {
    description: "Problems found planning scripts, by code"
});
/** How long plans take. */
export const planTime = /*#__PURE__*/ Metric.timer("effect-diagram/Script/plan", {
    description: "Time taken to plan a script into a line"
});
/**
 * Plans a script for an actor from its first state, against one reading of the page, at the frame rate provided:
 * every moment a fact pins on its frame, every mistake a Problem.
 */
export const plan = /*#__PURE__*/ Effect.fn("effect-diagram/Script/plan")(function* (script, actor, first, options) {
    const line = Hash.string(`${actor.name}\u0000${options?.seed ?? ""}`);
    const [took, made] = yield* Effect.timed(Effect.flatMap(fold(actor, script.entries, first, line, options), (st) => Lines.make(st, actor, script.entries, first)));
    yield* Metric.update(planTime, took);
    yield* Effect.forEach(made.problems, (p) => Metric.update(problemCount, p.code), { concurrency: 1, discard: true });
    yield* Effect.annotateCurrentSpan({ facts: script.entries.length, problems: made.problems.length });
    return made;
});
/** A scroll's page at a time: moved up by the scroll. */
const scrolled = (state) => ({ x: 0, y: typeof state === "number" ? -state : 0 });
/**
 * Whether a value is an actor: a name, and its update, manner and drawing as functions. Total: any value may be asked.
 * An actor is a record an author writes, so it carries no brand.
 */
const isActor = (u) => Predicate.hasProperty(u, "name") && Predicate.isString(u.name) && Predicate.hasProperty(u, "update") &&
    Predicate.isFunction(u.update) && Predicate.hasProperty(u, "manner") && Predicate.isFunction(u.manner) &&
    Predicate.hasProperty(u, "draw") && Predicate.isFunction(u.draw);
/**
 * An actor standing on another's line, which moves under it: a scroll's page (a number line, the page moved up by
 * it), or any line whose state `where` places. Its `ride` is given the ground while a state holds; its moves are the
 * page's, drawn where the page is.
 */
export const riding = /*#__PURE__*/ dual((args) => isActor(args[0]), (actor, ground, where) => {
    const ridden = {
        at: (time) => Effect.map(ground.at(time), (state) => (where === undefined ? scrolled(state) : where(state)))
    };
    return { ...actor, ground: ridden };
});
// ── codes ────────────────────────────────────────────────────────────────────────────────────────────
/**
 * The codes a plan's Problems carry, a row each: what went wrong and what the plan did instead. The one table the
 * motion skill and the docs read, as `Problem.codes` is for a diagram's. Every one is a warning, as `Problem.make`
 * gives any namespaced code: the line is still planned, and still plays.
 */
// dprint-ignore: a code and its meaning a row
const ROWS = [
    ["script/unknown-part", "A fact names a part the page doesn't have: the fact doesn't happen. A camera that opens on one opens on the whole page."],
    ["script/unknown-pose", "A Posed fact names a pose the actor doesn't have (its facts' Schema lists its poses): the fact doesn't happen."],
    ["script/unknown-way", "A fact's `by` names a way of moving the actor's manner doesn't offer: the move is the plain blend instead."],
    ["script/unknown-fact", "The actor doesn't understand the fact: it isn't one of the actor's facts, or the actor takes no fact of its kind. The fact doesn't happen."],
    ["script/unreachable", "The state the fact asks for can't be reached, for the reason given: the fact doesn't happen, or its move is the plain blend."],
    ["script/invalid-state", "The fact makes a state that doesn't hold (a patch the actor's Schema refuses): the fact doesn't happen."],
    ["script/pin-order", "A fact is pinned to a time before the fact before it: its time is dropped, and it follows that fact instead."],
    ["script/no-room", "The move can't fit before the time its fact pins: its moment lands late, by `expected.late` ms. Give it more room, or pin another of its moments (`expected.keys`)."],
    ["script/late", "A live fact told `within` a time can't land by then: its moment lands late, by `expected.late` ms, and a host waiting on it (a presenter's lead) sends its input first. Tell it sooner, or give it longer."],
    ["script/unknown-moment", "The moment the actor pins a fact by isn't one its move has: the move's end is pinned instead."],
    ["script/input", "A live line's host failed to perform a contact or a held part's move, for the reason given: the line plays on without it."]
];
/** Every code a plan's Problems carry, with its severity and what it means. */
export const codes = /*#__PURE__*/ Array.map(ROWS, ([code, summary]) => ({ code, severity: "warning", summary }));
