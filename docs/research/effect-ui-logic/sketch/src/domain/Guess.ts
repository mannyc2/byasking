/**
 * A guess the tutor states instead of asking ("I read your example as half
 * knowing"), with the readings the learner can switch to. Host-free: the
 * server, the agent's tool contract and every surface share this Schema.
 */
import { Schema } from "effect"

export const ReadingId = Schema.String
export const Reading = Schema.Struct({ id: ReadingId, label: Schema.String })
export type Reading = typeof Reading.Type

export const Guess = Schema.Struct({
  id: Schema.String,
  /** The sentence up to the reading: "I read your example as". */
  lead: Schema.String,
  readings: Schema.Array(Reading),
  /** The reading the tutor picked. */
  picked: ReadingId,
  /** Why the tutor thinks this, shown only when asked. */
  why: Schema.String
})
export type Guess = typeof Guess.Type

export class GuessError extends Schema.TaggedError<GuessError>()("GuessError", {
  reason: Schema.String
}) {}
