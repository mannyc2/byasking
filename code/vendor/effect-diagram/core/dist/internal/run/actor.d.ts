import * as Page from "@effect-diagram/motion/Page";
import * as Script from "@effect-diagram/motion/Script";
import type * as Text from "@effect-diagram/text/Text";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import type { DragTarget } from "../catalog/catalogTypes.js";
import type { Diagram, DrawOptions } from "./diagramTypes.js";
/**
 * How a type moves on a clock, as its `drag` says how it moves under a pointer: what `Diagram.actor` makes of it.
 * @stability unstable
 */
export interface Motion<M, F = Script.Fact, R = never> {
    /** The facts it understands: `Script.Fact`, or a union of the shared facts it takes and its own. */
    readonly facts: Schema.Codec<F, unknown>;
    /** What a fact makes true; absent: a `Patched` fact's patch, checked by the type's Schema. */
    readonly update?: ((model: M, fact: F) => Effect.Effect<M, Script.ScriptError, Page.Page>) | undefined;
    /** How it goes from one state to another, its states mixed by the joins; absent: the thesis's blend, drawn. */
    readonly manner?: Script.Manner<M, R> | undefined;
    /** What moves while a state holds. */
    readonly idle?: Script.Actor<M, F, R>["idle"];
    /** How it rides a ground that moves under it while a state holds: `Script.riding` gives it the ground. */
    readonly ride?: Script.Actor<M, F, R>["ride"];
    /** Which moment of its move a fact's time names; the move's end when none. */
    readonly align?: Script.Actor<M, F, R>["align"];
    /** Its named points in the page's space: what a contact touches with, where a prop is held. */
    readonly points?: Script.Actor<M, F, R>["points"];
    /** How long a state holds at least before a fact with no time follows it. */
    readonly hold?: Duration.Duration | undefined;
}
/**
 * A type that moves on a clock: the members `Diagram.make` attaches when it is given a `motion`.
 * @stability unstable
 */
export interface Moving<M, F, R> {
    readonly motion: Motion<M, F, R>;
}
/**
 * The thesis's motion for any type: the shared facts, a `Patched` fact's patch as the update, and the blend.
 * @stability unstable
 */
export declare const thesis: <M, E>(self: Diagram<M, E>) => Motion<M>;
/** An actor of a type from a motion: mixed by its manner when it has one, else drawn by the thesis's blend. */
export declare const fromMotion: <M, E, F, R>(self: Diagram<M, E>, motion: Motion<M, F, R>, options: DrawOptions | undefined) => Script.Actor<M, F, R | Text.TextMetrics>;
/**
 * A type's manner, where it moves by one as a character does (`Diagram.moving` with a `manner`): what a drag's
 * `between`s join its states by (`Diagram.Generated.join`) and what plays its changes (`Diagram.DragTarget.move`). It
 * is taken to need no service but the page: a board plays a move that can't be had as the cross-fade it plays a plain
 * type's change as.
 */
export declare const mannerOf: <M>(self: unknown) => Script.Manner<M> | undefined;
/**
 * A type's change of state as its own move (DESIGN-3 §17), where it moves by a manner: the change planned as a script
 * plans its one fact (`Script.plan`), from one state to the other by the manner and its joins, on an empty page and
 * with no idle; its states on the plan's clock. A type with no manner has none, and a board cross-fades its drawings.
 */
export declare const moveOf: <M, E>(self: Diagram<M, E>, options: DrawOptions | undefined) => DragTarget<M>["move"];
