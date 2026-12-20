import { ErrorReporter, Schema } from "effect"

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
export class GradeUnavailable extends Schema.TaggedError<GradeUnavailable, { readonly brand: unique symbol }>()(
  "GradeUnavailable",
  { problem: GradeProblem }
) {
  readonly [ErrorReporter.ignore] = true
  override get message() {
    return `The answer wasn't graded: ${gradeWords[this.problem]}. No check was recorded. Fix: ask the learner the question again.`
  }
}

/** A beat our model wrote broke the stage's rules, so it isn't shown. */
export class BeatRejected extends Schema.TaggedError<BeatRejected, { readonly brand: unique symbol }>()(
  "BeatRejected",
  { problems: Schema.Array(Schema.String) }
) {
  readonly [ErrorReporter.ignore] = true
  override get message() {
    return `The beat wasn't shown: ${this.problems.join("; ")}. Scenes are our own drawings in plain text, with at most three link hues. Fix: write the beat again within those rules.`
  }
}
