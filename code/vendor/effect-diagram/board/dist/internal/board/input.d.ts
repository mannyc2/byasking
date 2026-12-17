import * as Scene from "@effect-diagram/scene/Scene";
import * as Effect from "effect/Effect";
import { type Live, type Message } from "./live.js";
/** One message, in order: a pointer's (`pointed`), a key's, a camera's input, or a rebase of the drag in hand. */
export declare const handle: <M, E>(live: Live<M, E>, input: Message) => Effect.Effect<void, never, never>;
/**
 * One message, in order: an input steps every tool (`Options.tools`) with it, in the order given, then the board
 * handles it (`alone`); a rebase is the board's alone. A tool that throws fails that input alone, as a stage's does:
 * the board leaves the input unhandled, the tools as they stood, and goes on with the next. No caller waits on an
 * input (`Board.input` answers once it is offered), so the defect is logged with its cause.
 */
export declare const stepped: <M, E>(live: Live<M, E>, message: Message) => Effect.Effect<void>;
/** A press's part: the mark under it, else the nearest whose 24 px press plate holds the point. */
export declare const pressedAt: (scene: Scene.Scene, at: Scene.Point) => string | undefined;
