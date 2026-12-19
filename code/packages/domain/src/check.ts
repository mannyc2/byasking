import { Schema } from "effect"
import { JobId } from "./ids.ts"

export const Level = Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 5 })).pipe(Schema.brand("Level"))
export type Level = typeof Level.Type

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
