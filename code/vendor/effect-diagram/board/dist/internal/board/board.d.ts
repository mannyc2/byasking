/**
 * The board's session (`Board.make`): a live context the steps share, its document in one `TxRef` that only a commit
 * writes (`commit.ts`), a mailbox read in order, and the drag the board holds. `makeRecorded` (`Board.makeRecorded`)
 * also gives what a harness needs and no page does: a way to wait until the board is idle (every input handled, the
 * drag's renders landed, no transition between frames), and a log of every event and frame.
 */
import * as Diagram from "@effect-diagram/core/Diagram";
import type * as Camera from "@effect-diagram/scene/Camera";
import type * as Scene from "@effect-diagram/scene/Scene";
import type * as Text from "@effect-diagram/text/Text";
import * as Effect from "effect/Effect";
import * as Fiber from "effect/Fiber";
import type * as Scope from "effect/Scope";
import { type Board, type Options, type Recorded } from "./boardTypes.js";
import * as Conflict from "./conflict.js";
import * as Histories from "./history.js";
import { type Commit, type Live, type Log } from "./live.js";
export { pressedAt } from "./input.js";
/** How the board forks a fiber it runs for its life: in its scope, so the scope's close ends it. */
export type Fork = <A, E, R>(effect: Effect.Effect<A, E, R>) => Effect.Effect<Fiber.Fiber<A, E>, never, Scope.Scope | R>;
/**
 * Seams for planted mutants (`test/board/`, `test/interaction/`), each the board's own when absent: how a change
 * commits, how a mark names the history, how far a reader of `events` may fall behind, how a drag in hand meets a
 * change landed under it, how a drag reads the board's camera, how many rounds the bindings react in, and how the
 * board forks the fibers it runs for its life.
 */
export interface Seams {
    readonly commit?: Commit | undefined;
    readonly marks?: Histories.Marks | undefined;
    readonly capacity?: number | undefined;
    readonly decide?: Conflict.Rule | undefined;
    readonly camera?: ((camera: Camera.Camera, scene: Scene.Scene) => Camera.Camera) | undefined;
    readonly rounds?: number | undefined;
    readonly fork?: Fork | undefined;
}
/** What `make` makes: the board and its live context. */
export interface Made<M, E> {
    readonly board: Board<M>;
    readonly live: Live<M, E>;
}
/** A board for a model, and whether it is idle; it lives as long as the scope. */
export declare const make: <M, E, R>(diagram: Diagram.Diagram<M, E>, model: M, options: Options<M, R>, log?: Log, seams?: Seams) => Effect.Effect<Made<M, E>, never, Scope.Scope | Text.TextMetrics | R>;
/** A board that keeps its log, and settles on its idle latch (`Board.makeRecorded`), its mutants at `seams`. */
export declare const makeRecorded: <M, E, R>(diagram: Diagram.Diagram<M, E>, model: M, options: Options<M, R>, seams?: Seams) => Effect.Effect<Recorded<M>, never, Scope.Scope | Text.TextMetrics | R>;
