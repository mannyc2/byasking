/**
 * A live line (DESIGN-3 §15, §16): a line that grows while it plays, for facts learned as they come (an agent's
 * actions, a docs tour, a reader). A told fact is appended, planned with the facts told in the same frame
 * (`Stream.groupedWithin`). Appended before the frame its move leaves on is drawn, it is planned as a film plans it,
 * so a live line told a script's facts in time draws the film's frames. Told later, taken back (its `tell` interrupted
 * before its moment is drawn), or met by a new reading of the page, what is still to come is planned again from the
 * state on the next frame, its velocity kept, as a `Motion.player`'s interrupt keeps what is on screen moving. A `tell`
 * completes when its fact's own moment is drawn. Frames are paced on the `Clock` on one grid from the start, at the
 * film's `FrameRate` (a player's `FrameClock` ticks at its own rate, so a line keeps its own grid); the contacts due on
 * a frame go to `Host.Input` after it, when the host takes input.
 */
import * as Problem from "@effect-diagram/doc/Problem";
import * as Cause from "effect/Cause";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as Metric from "effect/Metric";
import * as Schema from "effect/Schema";
import * as Stream from "effect/Stream";
import * as SubscriptionRef from "effect/SubscriptionRef";
import { Page } from "./pageTypes.js";
import { type Actor, type Moment } from "./scriptTypes.js";
declare const LiveError_base: Schema.Class<LiveError, Schema.TaggedStruct<"LiveError", {
    readonly reason: Schema.String;
}>, Cause.YieldableError & {
    readonly "~effect-diagram/motion/LiveError": unique symbol;
}>;
/** A told fact that won't be drawn: the line closed, its page failed, or the fact can't happen. */
export declare class LiveError extends /*#__PURE__*/ LiveError_base {
}
/**
 * A line that grows while it plays: `Script.live` makes one.
 * @stability unstable
 */
export interface Live<S, F> {
    /**
     * Appends a fact, and completes with its own moment (the one its time would pin) when that moment is drawn. Taken
     * back when it is interrupted before then: to stop waiting and keep the fact, wait on a fork of it.
     */
    readonly tell: (fact: F, options?: TellOptions) => Effect.Effect<Moment, LiveError>;
    /** The state on each frame drawn from when it is read, paced on the `Clock`. */
    readonly frames: Stream.Stream<S>;
    /** The state drawn last. */
    readonly current: SubscriptionRef.SubscriptionRef<S>;
    /** Each named moment as it is drawn, on the live line's own frames and times: contacts, landings. */
    readonly moments: Stream.Stream<Moment>;
    /**
     * Each Problem a plan finds, once, at its fact's place in that plan; and each input the host failed to perform
     * (`script/input`), at the place of the fact it was for.
     */
    readonly problems: Stream.Stream<Problem.Problem>;
}
/**
 * How a fact is told to a live line.
 * @stability unstable
 */
export interface TellOptions {
    /**
     * How long from the tell its own moment may take at most: a host's input waiting on it, as a presenter's lead does.
     * Its manner is told the room, its keys give to fit, and a move that still can't make it lands late, `script/late`
     * at the fact. As soon as it can when not given.
     */
    readonly within?: Duration.Input | undefined;
}
/** How long a told fact takes to be drawn. */
export declare const tellTime: Metric.Histogram<Duration.Duration>;
/**
 * A live line for an actor from its first state: facts told to it are planned as they come and drawn on the `Clock`.
 * Its player and planner run in the scope; closing it fails every fact not yet drawn with a `LiveError`.
 * @stability unstable
 */
export declare const live: <S, F, R>(actor: Actor<S, F, R>, first: S) => Effect.Effect<Live<S, F>, never, import("effect/Scope").Scope | Page | R>;
export {};
