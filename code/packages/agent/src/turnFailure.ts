import { Cause, Effect, ErrorReporter, Option, Schema, Stream } from "effect"
import { AiError } from "effect/ai"
import { BudgetExhausted } from "./errors.ts"
import type { AgentStreamEvent } from "@tutor/core/hosted/events"
import { exhaustedNotice } from "./spend.ts"

const MODEL_UNAVAILABLE =
  "The tutor's model didn't answer. Nothing from this turn was kept. Fix: send your message again in a moment."
const TURN_FAILED =
  "The turn stopped on our side. Nothing from this turn was kept. Fix: send your message again, and reload the page if it keeps happening."

/** An expected failure, written for the learner: our own errors and the tools' declared ones. */
const isShowable = (error: unknown): error is { readonly _tag: string; readonly message: string } =>
  typeof error === "object" &&
  error !== null &&
  ErrorReporter.ignore in error &&
  "_tag" in error &&
  typeof error._tag === "string" &&
  "message" in error &&
  typeof error.message === "string"

const isBudgetExhausted = Schema.is(BudgetExhausted)

const failed = (error: string, message: string): AgentStreamEvent => ({ _tag: "Failed", error, message })

/**
 * How a stopped turn ends: in the learner's words, never with a model's or a key's details. A turn the budget stopped
 * says when the next budget starts, too.
 */
export const failedOf = <E>(cause: Cause.Cause<E>): Stream.Stream<AgentStreamEvent> => {
  if (Cause.hasInterruptsOnly(cause)) return Stream.fromEffect(Effect.interrupt)
  const error = Option.getOrUndefined(Cause.findErrorOption(cause))
  if (isShowable(error)) {
    const end = Stream.make(failed(error._tag, error.message))
    return isBudgetExhausted(error) ? Stream.concat(Stream.fromEffect(exhaustedNotice(error)), end) : end
  }
  if (AiError.isAiError(error)) return Stream.make(failed("ModelUnavailable", MODEL_UNAVAILABLE))
  return Stream.fromEffect(Effect.as(Effect.logError("A hosted turn failed", cause), failed("TurnFailed", TURN_FAILED)))
}
