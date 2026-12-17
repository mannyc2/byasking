/**
 * Each epoch's start, as a law reads it off the previews (drag-semantics §3 and §4): the press's at epoch 0; after a
 * switch or a chain step, the state the spec before it reaches that the epoch's `matchId` names next, the keys of the
 * starts passed through coming first, joined by `>`; after going back through a chain, the start passed through that
 * the `matchId` names. Each start is drawn by the law, through the target's own `render`, from the start before it, as
 * the engine draws the state a switch goes on from. A law walking the drag keeps the spec each epoch goes on with
 * (`Session.spec`, read settled in that epoch); a start whose epoch, or one before it, it never saw settled is not
 * known, nor one past the press where the target keys no state. Plain, apart from the renders it draws.
 */
import type * as Scene from "@effect-diagram/scene/Scene";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Result from "effect/Result";
import type * as Drag from "../../../Drag.js";
import { type Ctx } from "./context.js";
import { type Run, type Seen } from "./drive.js";
import { type Point } from "./space.js";
/** Where an epoch's states are drawn from. */
export interface Start<S, A> {
    /** The keys of the starts passed through to it, joined by `>`: `""` at the press. */
    readonly path: string;
    readonly state: S;
    readonly scene: Scene.Scene;
    /**
     * What a drop on the start itself lands (drag-semantics §5): the switch's action, after those before it where the
     * target chains (`Target.chain`); none at the press.
     */
    readonly before: Option.Option<A>;
    /** What the epoch's spec reaches, as a preview names it: chained after `before` where the target chains. */
    readonly listed: ReadonlyArray<A>;
    /** The spec the drag goes on with from here. */
    readonly spec: Drag.Spec<S, A>;
    /** The start before it, which going back through the chain returns to. */
    readonly up: Option.Option<Start<S, A>>;
}
/** Each epoch's start by its number, or why it is not known. */
export type Starts<S, A> = ReadonlyMap<number, Result.Result<Start<S, A>, string>>;
/** Each epoch's spec, read once a preview of it settles. */
export type Specs<S, A> = ReadonlyMap<number, Drag.Spec<S, A>>;
/**
 * Sends samples at each point in turn, `dt` ms apart, letting the drag settle after each (`walkSettled`), and keeps
 * the spec each epoch goes on with, read once it settles there.
 */
export declare const walkKeeping: <S, A, R, E>(run: Run<S, A, R, E>, points: ReadonlyArray<Point>, dt: number) => Effect.Effect<Specs<S, A>, import( "./drive.js").Failure, never>;
/** Each epoch's start, from the press's on: what a law reads off `seen`, the previews of a walk that kept `specs`. */
export declare const startsOf: <S, A, R, E>(ctx: Ctx<S, A, R, E>, seen: ReadonlyArray<Seen<A>>, specs: Specs<S, A>) => Effect.Effect<Starts<S, A>, never, R>;
/** A state a preview shows, drawn by the target from its epoch's start, and the key its held part goes by there. */
export interface Shown<S> {
    readonly state: S;
    readonly scene: Scene.Scene;
    readonly key: string;
}
/**
 * The state `shown` makes from `start` (from the press's where the target chains, whose previews say their state from
 * the press), drawn by the target from the start's scene, with the key the held part goes by there (`heldKey`); or why
 * it cannot be drawn so.
 */
export declare const shownFrom: <S, A, R, E>(ctx: Ctx<S, A, R, E>, start: Start<S, A>, shown: A) => Effect.Effect<Result.Result<Shown<S>, string>, never, R>;
