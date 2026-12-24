import { Schema } from "effect"
import { LearnerId } from "@tutor/domain"
import { Instant } from "../views.ts"

/** A learner has reviews waiting. It says how many and never which, so nothing about a course leaves the store. */
export const ReviewDue = Schema.TaggedStruct("ReviewDue", {
  /** The same on every delivery of one reminder. */
  dedupeKey: Schema.String,
  learnerId: LearnerId,
  dueAt: Instant,
  dueCount: Schema.Int.check(Schema.isGreaterThanOrEqualTo(1))
})
export type ReviewDue = typeof ReviewDue.Type
