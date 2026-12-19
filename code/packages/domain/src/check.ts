import { Schema } from "effect"
import { JobId } from "./ids.ts"

export const Level = Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 5 })).pipe(Schema.brand("Level"))
export type Level = typeof Level.Type

/** What each level means, from 0 to 5. The tutor grades by these words, and the learner reads the same ones. */
export const levelMeanings = [
  "not met",
  "recognises it",
  "explains it with help",
  "uses it unaided",
  "uses it on a later day",
  "handles edge cases and can teach it back"
] as const

export const CheckKind = Schema.Literals(["diagnostic", "practice", "review", "edge_case", "teachback", "final"])
export type CheckKind = typeof CheckKind.Type

export const Outcome = Schema.Literals(["correct", "partial", "wrong"])
export type Outcome = typeof Outcome.Type

export const Confidence = Schema.Literals(["low", "medium", "high"])
export type Confidence = typeof Confidence.Type

export const Rating = Schema.Literals(["again", "hard", "good", "easy"])
export type Rating = typeof Rating.Type

export const HintCount = Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 10 }))
export type HintCount = typeof HintCount.Type

/** Who decided a check's outcome: the tutoring agent, a decision model, or an import job reading a past session. */
export const Grader = Schema.TaggedUnion({
  Agent: {},
  Decision: { model: Schema.String },
  Import: { jobId: JobId }
})
export type Grader = typeof Grader.Type
