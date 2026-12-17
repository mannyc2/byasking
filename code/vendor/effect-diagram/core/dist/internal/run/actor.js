/**
 * Every diagram is an actor (DESIGN-3 §4): `Diagram.actor` makes a script's actor of any type, as `Diagram.dragTarget`
 * makes a drag target of one. A type with a `motion` that has a manner moves by it, its states mixed by its joins. A
 * type with none moves by the thesis's own blend: each key drawn after the one before (so its layout keeps what it
 * can), and the marks of each two drawings blended by `Transition.between`. Its facts are patches to its model. A drag
 * on a type with a manner plays each change of state as that manner's move (`moveOf`, DESIGN-3 §17).
 */
import * as Patch from "@effect-diagram/doc/Patch";
import * as Transition from "@effect-diagram/morph/Transition";
import * as Manner from "@effect-diagram/motion/Manner";
import * as Page from "@effect-diagram/motion/Page";
import * as Script from "@effect-diagram/motion/Script";
import * as Array from "effect/Array";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Predicate from "effect/Predicate";
import * as Result from "effect/Result";
import * as Schema from "effect/Schema";
import * as Stream from "effect/Stream";
import { totalWith } from "./draw.js";
const isPatched = /*#__PURE__*/ Schema.is(Script.Patched);
/** What a failed patch says: each problem's place and message. */
const reasonOf = (error) => error.reason._tag === "TooLarge"
    ? `past the ${error.reason.limit} limit`
    : Array.join(Array.map(error.reason.problems, (p) => `${p.at === "" ? "/" : p.at}: ${p.message}`), "; ");
/** The tag of a fact, for a Problem. */
const tagOf = (fact) => Predicate.hasProperty(fact, "_tag") && typeof fact._tag === "string" ? fact._tag : "?";
/** A plain diagram's answer to a fact: a `Patched` fact's patch, checked by its Schema; nothing else. */
const patched = (self) => {
    const apply = Patch.apply(self);
    return (model, fact) => {
        const told = fact;
        return isPatched(told)
            ? Result.match(apply(model, told.patch), {
                onFailure: (error) => Effect.fail(new Script.InvalidState({ reason: reasonOf(error) })),
                onSuccess: (next) => Effect.succeed(next)
            })
            : Effect.fail(new Script.UnknownFact({ fact: tagOf(told) }));
    };
};
/**
 * The thesis's motion for any type: the shared facts, a `Patched` fact's patch as the update, and the blend.
 * @stability unstable
 */
export const thesis = (self) => ({ facts: Script.Fact, update: patched(self) });
/** The thesis's drawn blend: a key drawn after the one before it, a change's marks blended by `Transition.between`. */
const blended = (self, options) => ({
    after: (model, previous) => Effect.map(totalWith(self, model, { ...options, previous: Option.getOrUndefined(previous) }), (d) => d.scene),
    between: (from, to, length) => {
        const transition = Transition.between(from, to, { duration: length });
        return (elapsed) => transition.sample(Duration.toMillis(elapsed));
    }
});
/** An actor of a type from a motion: mixed by its manner when it has one, else drawn by the thesis's blend. */
export const fromMotion = (self, motion, options) => ({
    name: self.name,
    state: self.schema,
    facts: motion.facts,
    update: motion.update ?? patched(self),
    manner: motion.manner ?? Manner.blend(),
    draw: (model) => Effect.map(totalWith(self, model, options), (d) => d.scene),
    idle: motion.idle,
    ride: motion.ride,
    align: motion.align,
    points: motion.points,
    hold: motion.hold,
    drawn: motion.manner === undefined ? blended(self, options) : undefined
});
/** Whether a value is a function a type may move by: a manner, as far as can be told of it while running. */
const isManner = (u) => Predicate.isFunction(u);
/**
 * A type's manner, where it moves by one as a character does (`Diagram.moving` with a `manner`): what a drag's
 * `between`s join its states by (`Diagram.Generated.join`) and what plays its changes (`Diagram.DragTarget.move`). It
 * is taken to need no service but the page: a board plays a move that can't be had as the cross-fade it plays a plain
 * type's change as.
 */
export const mannerOf = (self) => Predicate.hasProperty(self, "motion") && Predicate.hasProperty(self.motion, "manner") &&
    isManner(self.motion.manner)
    ? self.motion.manner
    : undefined;
/** The page a drag's move is planned on: nothing on it, so a manner that reads it to move finds no part. */
const EMPTY = /*#__PURE__*/ Page.snapshotOf({}, { x: 0, y: 0, width: 0, height: 0 });
const NOWHERE = /*#__PURE__*/ Page.Page.of({
    now: /*#__PURE__*/ Effect.succeed(EMPTY),
    changes: /*#__PURE__*/ Stream.make(EMPTY)
});
/** The one change a drag's move is: a fact said after the start, which makes the state the move goes to. */
const CHANGE = /*#__PURE__*/ Script.make([/*#__PURE__*/ Script.after(/*#__PURE__*/ Script.Patched.make({ patch: [] }))]);
/**
 * A type's change of state as its own move (DESIGN-3 §17), where it moves by a manner: the change planned as a script
 * plans its one fact (`Script.plan`), from one state to the other by the manner and its joins, on an empty page and
 * with no idle; its states on the plan's clock. A type with no manner has none, and a board cross-fades its drawings.
 */
export const moveOf = (self, options) => {
    const manner = mannerOf(self);
    if (manner === undefined)
        return undefined;
    const drawing = (model) => Effect.map(totalWith(self, model, options), (d) => d.scene);
    return (from, to) => Script.plan(CHANGE, {
        name: self.name,
        state: self.schema,
        facts: Script.Patched,
        update: () => Effect.succeed(to),
        manner,
        draw: drawing
    }, from).pipe(Effect.map((line) => ({ duration: line.duration, at: line.at })), Effect.provideService(Page.Page, NOWHERE));
};
