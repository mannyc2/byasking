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

/** Where an FSRS card is in its life, as FSRS-6 names it. */
export const FsrsState = Schema.Literals(["new", "learning", "review", "relearning"])
export type FsrsState = typeof FsrsState.Type

/**
 * A card scheduled by FSRS-6: its memory model (stability in days, difficulty from 1 to 10) and what it was last given.
 * `step` is the ladder rung nearest its interval, -1 before the first rating, so the ladder can take over from it if
 * the schedule is switched back, and code that reads any card's step keeps working.
 */
export const FsrsCard = Schema.TaggedStruct("Fsrs", {
  step: Schema.Int,
  due: Schema.NullOr(Schema.DateTimeUtcFromMillis),
  stability: Schema.Finite,
  difficulty: Schema.Finite,
  elapsedDays: Schema.Int,
  scheduledDays: Schema.Int,
  learningSteps: Schema.Int,
  reps: Schema.Int,
  lapses: Schema.Int,
  state: FsrsState,
  lastReview: Schema.NullOr(Schema.DateTimeUtcFromMillis)
})
export type FsrsCard = typeof FsrsCard.Type

export const Card = Schema.Union([LadderCard, FsrsCard])
export type Card = typeof Card.Type

export const newCard: Card = { _tag: "Ladder", step: -1, due: null, reps: 0, lapses: 0 }

/** A card FSRS-6 has never rated. */
export const newFsrsCard: FsrsCard = {
  _tag: "Fsrs",
  step: -1,
  due: null,
  stability: 0,
  difficulty: 0,
  elapsedDays: 0,
  scheduledDays: 0,
  learningSteps: 0,
  reps: 0,
  lapses: 0,
  state: "new",
  lastReview: null
}

/** A pure scheduling step. It takes `at`, so a projection can replay it without a clock. */
export type ScheduleNext = (card: Card, rating: Rating, at: DateTime.Utc) => Card
