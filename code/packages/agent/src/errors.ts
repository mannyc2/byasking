import { Schema } from "effect"
import { Refusal } from "@tutor/domain"

// What the hosted agent can refuse. Each message reads `<what>. <why>. Fix: <step>`, and none is reported as a fault:
// they are answers the learner or the page can act on. Who pays is billing's to say, so its refusals are billing's own.
export { AgentUse, BudgetExhausted, ByoKeyProblem, ByoKeyRejected, NotEntitled } from "@tutor/billing/errors"

/** Why an answer couldn't be graded. */
export const GradeProblem = Schema.Literals(["refused", "timeout", "invalid_output", "model_error"])
export type GradeProblem = typeof GradeProblem.Type

const gradeWords: Record<GradeProblem, string> = {
  refused: "the grader declined to rate it",
  timeout: "the grader took too long",
  invalid_output: "the grader's answer wasn't a rating",
  model_error: "the grader's model didn't answer"
}

/** The Decision grader gave no rating, so no check was recorded: nothing is ever recorded on a guess. */
export class GradeUnavailable extends Refusal<GradeUnavailable, { readonly brand: unique symbol }>()(
  "GradeUnavailable",
  { problem: GradeProblem },
  ({ problem }) =>
    `The answer wasn't graded: ${gradeWords[problem]}. No check was recorded. Fix: ask the learner the question again.`
) {}

/** A beat our model wrote broke the stage's rules, so it isn't shown. */
export class BeatRejected extends Refusal<BeatRejected, { readonly brand: unique symbol }>()(
  "BeatRejected",
  { problems: Schema.Array(Schema.String) },
  ({ problems }) =>
    `The beat wasn't shown: ${problems.join("; ")}. Scenes are our own drawings in plain text, with at most three link hues. Fix: write the beat again within those rules.`
) {}
