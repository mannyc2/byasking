import * as Film from "@effect-diagram/motion/Film";
import * as Effect from "effect/Effect";
import type * as Rational from "effect/Rational";
import type { Board, PageOptions } from "./boardTypes.js";
/**
 * What a board among a film's cast is told besides how it names its parts: the rate its frames are worked out at,
 * when it is not the acting lines' own.
 * @stability unstable
 */
export interface CastOptions extends PageOptions {
    /** The rate the board's frames are worked out at; the acting lines' own unless said. */
    readonly rate?: Rational.Rational | undefined;
}
/** A board as one of a film's cast, answering the inputs of the lines acting on it. */
export declare const cast: <M, R>(board: Board<M>, acting: ReadonlyArray<Film.Cast<R>>, options?: CastOptions) => Effect.Effect<Film.Cast<R>>;
