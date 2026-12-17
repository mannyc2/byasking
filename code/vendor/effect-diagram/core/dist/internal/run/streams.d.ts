import type * as Text from "@effect-diagram/text/Text";
import * as Stream from "effect/Stream";
import type { Diagram, Drawn, DrawOptions } from "./diagramTypes.js";
/**
 * One drawing per model of a stream. A new model cancels a stale layout within one slice, and that model is not drawn;
 * in between, after each slice that leaves the drawing's run a better scene than the last (`Kernel.Run`'s `peek`),
 * that scene, `provisional`. The built-in drawings do not peek yet, so each gives its drawing alone.
 */
export declare const scenes: <M, E>(self: Diagram<M, E>) => <R, Err>(models: Stream.Stream<M, Err, R>, options?: DrawOptions) => Stream.Stream<Drawn<M>, Err, R | Text.TextMetrics>;
/**
 * Draws the complete parts of JSON text as it streams in (an LLM writing a model): after each chunk that completes a
 * part, the text so far from its first `{`, a part half written left for a later chunk and the open lists and objects
 * closed, salvaged and drawn as `scenes` draws a model. While any of the text lies outside what is drawn, an `omitted`
 * warning says how much is; text that does not read leaves the drawing where it last read, with a `syntax` error.
 */
export declare const prefixes: <M, E>(self: Diagram<M, E>) => <R, Err>(text: Stream.Stream<string, Err, R>, options?: DrawOptions) => Stream.Stream<Drawn<M>, Err, R | Text.TextMetrics>;
