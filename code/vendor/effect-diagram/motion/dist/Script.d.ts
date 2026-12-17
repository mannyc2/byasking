import * as Lives from "./internal/motion/scriptLive.js";
export type { PlanOptions } from "./internal/motion/plan.js";
export { LiveError } from "./internal/motion/scriptLive.js";
export type { Live, TellOptions } from "./internal/motion/scriptLive.js";
export { Arrived, Contact, ContactFact, Dropped, Fact, Frame, FrameRate, Held, Hovered, InvalidState, Moment, Patched, Posed, Pressed, Restyled, Scrolled, Span, Typed, UnknownFact, UnknownPart, UnknownPose, UnknownWay, Unreachable } from "./internal/motion/scriptTypes.js";
export type { Actor, Drawn, Entry, Focus, Ground, Key, Layer, Length, Line, Manner, Move, Placed, Room, Script, ScriptError } from "./internal/motion/scriptTypes.js";
/**
 * A script of these entries, in order.
 * @stability unstable
 */
export declare const make: <E extends import( "./Script.js").Entry<unknown>>(entries: Iterable<E>) => import( "./Script.js").Script<E["fact"]>;
/**
 * A fact on a time: a number is milliseconds.
 * @stability unstable
 */
export declare const at: <F>(time: import("effect/Duration").Input, fact: F) => import( "./Script.js").Entry<F>;
/**
 * A fact after the one before it, once that change is done and its state has held for the actor's least hold.
 * @stability unstable
 */
export declare const after: <F>(fact: F) => import( "./Script.js").Entry<F>;
/**
 * A fact on a word of the narration: when the narration says it.
 * @stability unstable
 */
export declare const onWord: <F>(word: string, fact: F) => import( "./Script.js").Entry<F>;
/**
 * A script's JSON Schema against the facts an actor understands: what an agent may write.
 * @stability unstable
 */
export declare const schema: <F>(facts: import("effect/Schema").Codec<F, unknown>) => import("effect/Schema").Struct<{
    readonly entries: import("effect/Schema").$Array<import("effect/Schema").Struct<{
        readonly at: import("effect/Schema").optionalKey<import("effect/Schema").DurationFromMillis>;
        readonly word: import("effect/Schema").optionalKey<import("effect/Schema").String>;
        readonly fact: import("effect/Schema").Codec<F, unknown, never, never>;
    }>>;
}>;
/**
 * A script read from JSON against an actor's facts, or every Problem in it, each at its path.
 * @stability unstable
 */
export declare const decode: <F>(facts: import("effect/Schema").Codec<F, unknown>) => (json: unknown) => import("effect/Result").Result<import( "./Script.js").Script<F>, ReadonlyArray<import("@effect-diagram/doc/Problem").Problem>>;
/**
 * Every code a plan's Problems carry, with its severity and what it means: the one table the motion skill and the docs
 * read, as `Problem.codes` is for a diagram's.
 * @stability unstable
 */
export declare const codes: readonly import("@effect-diagram/doc/Problem").TypeCodeInfo[];
/**
 * Plans a script for an actor from its first state, against one reading of the page, at the `FrameRate` provided.
 * @stability unstable
 */
export declare const plan: <S, F, R>(script: import( "./Script.js").Script<NoInfer<F>>, actor: import( "./Script.js").Actor<S, F, R>, first: S, options?: import( "./Script.js").PlanOptions | undefined) => import("effect/Effect").Effect<import( "./Script.js").Line<S, R>, never, import( "./Page.js").Page | R>;
/**
 * An actor standing on another's line, which moves under it: a scroll's page (a number line, the page moved up by
 * it), or any line whose state `where` places. The actor's `ride` is given that ground while a state holds, and the
 * line reads it at any time it likes; the actor's own moves are the page's, drawn where the page is.
 *
 * ```ts
 * const scroll = yield* Script.plan(scrolls, View.scroller({ align: "end" }), View.top)
 * const line = yield* Script.plan(facts, Diagram.actor(Mascot).pipe(Script.riding(scroll)), first)
 * ```
 * @stability unstable
 */
export declare const riding: {
    <G, R2>(ground: import( "./Script.js").Line<G, R2>, ...where: [G] extends [number] ? [where?: (state: G) => import( "./Page.js").Point] : [where: (state: G) => import( "./Page.js").Point]): <S, F, R>(actor: import( "./Script.js").Actor<S, F, R>) => import( "./Script.js").Actor<S, F, R | R2>;
    <S, F, R, G, R2>(actor: import( "./Script.js").Actor<S, F, R>, ground: import( "./Script.js").Line<G, R2>, ...where: [G] extends [number] ? [where?: (state: G) => import( "./Page.js").Point] : [where: (state: G) => import( "./Page.js").Point]): import( "./Script.js").Actor<S, F, R | R2>;
};
/**
 * How many Problems plans have found, by code: a `Metric.frequency`.
 * @stability unstable
 */
export declare const problemCount: import("effect/Metric").Frequency;
/**
 * How long plans take: a `Metric.timer`.
 * @stability unstable
 */
export declare const planTime: import("effect/Metric").Histogram<import("effect/Duration").Duration>;
/**
 * A line that grows while it plays, for facts learned as they come: each told fact appended, planned with those told
 * in the same frame, and its `tell` done when its own moment is drawn, on the page as it reads then. A fact told before
 * its move would leave plays as a film of the same facts would; one told late, taken back or met by a new reading of
 * the page is planned again from the next frame's state, its velocity kept. A fact told `within` a time is due by then, as a host's input
 * waiting on it is: its manner told the room, its keys giving to fit, and what still can't make it `script/late`.
 * Frames are paced on the `Clock`, and each contact due on one goes to `Host.Input` when the host takes input.
 * @stability unstable
 */
export declare const live: <S, F, R>(actor: import( "./Script.js").Actor<S, F, R>, first: S) => import("effect/Effect").Effect<Lives.Live<S, F>, never, import("effect/Scope").Scope | import( "./Page.js").Page | R>;
/**
 * How long a live line takes to draw a told fact's moment: a `Metric.timer`.
 * @stability unstable
 */
export declare const tellTime: import("effect/Metric").Histogram<import("effect/Duration").Duration>;
