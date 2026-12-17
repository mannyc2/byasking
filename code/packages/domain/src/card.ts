import { DateTime, Schema } from "effect"
import type { Rating } from "./check.ts"

/**
 * A skill's review card. M0 uses the ladder; FSRS-6 adds its own case in M4, behind the same ReviewScheduler.
 * step is -1 before the first rating.
 */
export const LadderCard = Schema.TaggedStruct("Ladder", {
  step: Schema.Int,
  due: Schema.NullOr(Schema.DateTimeUtcFromMillis),
  reps: Schema.Int,
  lapses: Schema.Int
})
export type LadderCard = typeof LadderCard.Type

export const Card = Schema.Union([LadderCard])
export type Card = typeof Card.Type

export const newCard: Card = { _tag: "Ladder", step: -1, due: null, reps: 0, lapses: 0 }

/** A pure scheduling step (settled 2026-12-16, question 9): it takes `at` so the projection can run inside transactionSync. */
export type ScheduleNext = (card: Card, rating: Rating, at: DateTime.Utc) => Card
