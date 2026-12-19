import { type DateTime, Schema } from "effect"
import type { Rating } from "./check.ts"

/**
 * A skill's review card. The ladder is the only schedule today; another one adds its own case here, behind the same
 * ReviewScheduler. step is -1 before the first rating.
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

/** A pure scheduling step. It takes `at`, so a projection can replay it without a clock. */
export type ScheduleNext = (card: Card, rating: Rating, at: DateTime.Utc) => Card
