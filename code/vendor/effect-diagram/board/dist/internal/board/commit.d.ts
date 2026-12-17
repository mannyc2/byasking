/**
 * A change to the board, made and committed (contract C4's commit core, spec 04 §3.3). What it lands is worked out
 * outside any transaction: the patch moved onto the document as it stands (`since`), the bindings' reactions landed in
 * it, the page's `accept`, the drawing. Then one `Effect.tx` compares the document's version with the one the change
 * was made on, replaces the document and its history, and tells the change on the bus. No lock is held across
 * `accept`, so two changes can contend: a loser made against a `base` is refused, one made against the document now is
 * made again on the new one. Whatever the transaction's exit, the state is published from what it left
 * (`committing`), so an interrupt anywhere leaves the state and the document agreeing and the board taking changes.
 *
 * Why no lock: `v2/p4-board` ran every commit under a `Semaphore(1)` with `accept` inside it, so its compare-and-set
 * could never contend, and a commit interrupted between its `TxRef` and its state left every later edit refused.
 */
import * as Patch from "@effect-diagram/doc/Patch";
import type * as Problem from "@effect-diagram/doc/Problem";
import type * as Transition from "@effect-diagram/morph/Transition";
import * as Look from "@effect-diagram/scene/Look";
import * as Scene from "@effect-diagram/scene/Scene";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import type { Author, BatchOptions, BoardDoc } from "./boardTypes.js";
import * as Hlc from "./hlc.js";
import { type Commit, type Live, type Outcome, type Prepared } from "./live.js";
/**
 * How a landed change plays from the scene on screen: a transition's options (`play`), or a play of its own, given
 * the drawing and the model it lands on (a character's drop, `move.ts`).
 */
export type Landing<M> = Transition.TransitionOptions | ((scene: Scene.Scene, model: M) => Effect.Effect<void>);
/** The look a model is drawn in, as the pipeline paints it: the model's own `look` field over the look, and its type's. */
export declare const drawnIn: (look: Look.Look, model: unknown, type: string) => Look.Look;
/**
 * What a change asks for: a patch (an edit, an update, a restyle, a drop), the newest undo or redo step, or the newest
 * step since a mark undone for good (a bail).
 */
export type Request<M> = {
    readonly _tag: "Do";
    readonly target: "model" | "look";
    /** The patch, made from the document as the change reads it; none when nothing changes. */
    readonly patch: (doc: BoardDoc<M>) => Option.Option<Patch.Patch>;
    /** The version the patch was made against; none for the document as the change reads it. */
    readonly base: number | undefined;
    readonly by: Author;
    readonly motion?: Landing<M> | undefined;
} | {
    readonly _tag: "Undo" | "Redo";
} | {
    readonly _tag: "Bail";
    readonly name: string;
} | {
    /** Where other replicas' edits leave the document (`EventLog.sync`): a patch from it at `base`. */
    readonly _tag: "Pull";
    readonly target: "model" | "look";
    readonly patch: Patch.Patch;
    readonly base: number;
    readonly by: Author;
};
/** The most rounds bindings react in after one edit: a rule set that never settles stops there. */
export declare const ROUNDS = 8;
/**
 * A commit's transaction: compare and set on the version, then the document (its version and clock moved on, its
 * history as the change leaves it), its drawing and the change's positions replaced, and its entry offered to the
 * host's store. Made again when the document's look, its drawing or its history moved under the change.
 */
export declare const written: <M, E>(live: Live<M, E>, p: Prepared<M>) => Effect.Effect<Outcome<M>>;
/** A landed commit's event, told on the bus and logged in its transaction: the bus tells commits in version order. */
export declare const announced: <M, E>(live: Live<M, E>, p: Prepared<M>, outcome: Outcome<M>) => Effect.Effect<void>;
/** A prepared change committed in one transaction, the state published from what it left (`committing`). */
export declare const commit: Commit;
/**
 * A change, made and committed: made again while the document moves under it, unless it was made against a `base`,
 * which is then refused. The version it landed at, or the one the document stands at when there is nothing to change.
 */
export declare const change: <M, E>(live: Live<M, E>, request: Request<M>) => Effect.Effect<number, Problem.DiagramError>;
/**
 * The board's clock once it hears of `heard`, another replica's time (`Hlc.receive`): later than both, so every commit
 * after it sorts after what was heard. The clock alone: no version, no event.
 */
export declare const hear: <M, E>(live: Live<M, E>, heard: Hlc.Hlc) => Effect.Effect<void>;
/** Whether the fiber runs this board's `accept`: a resize there is skipped, as an edit there fails. */
export declare const accepting: <M, E>(live: Live<M, E>) => Effect.Effect<boolean>;
/** Lands a patch on the model or the look against `base` (a drop's press), played as `motion` says. */
export declare const land: <M, E>(live: Live<M, E>, target: "model" | "look", patch: Patch.Patch, by: Author, motion?: Landing<M>, base?: number) => Effect.Effect<number, Problem.DiagramError, never>;
/** Names the history as it stands (`Board.mark`). */
export declare const mark: <M, E>(live: Live<M, E>, name: string) => Effect.Effect<void, never, never>;
/** Every kept step since the mark as one step for each run of one target (`Board.squashToMark`). */
export declare const squashToMark: <M, E>(live: Live<M, E>, name: string) => Effect.Effect<void, never, never>;
/**
 * Every kept step since the mark undone, newest first, each a change through the page's `accept`, then the mark and
 * the redo steps made since it forgotten (`Board.bailToMark`). A refused step stops the bail and keeps the mark.
 */
export declare const bailToMark: <M, E>(live: Live<M, E>, name: string) => Effect.Effect<void>;
/** Runs `effect` as a batch of the board's (`Board.batch`): its fiber's changes keep their history as `options` says. */
export declare const batch: <M, E, A, Err, R>(live: Live<M, E>, effect: Effect.Effect<A, Err, R>, options: BatchOptions) => Effect.Effect<A, Err, R>;
