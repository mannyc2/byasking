import { ErrorReporter, Schema } from "effect"

// What the hosted agent can refuse. Each message reads `<what>. <why>. Fix: <step>`, and none is reported as a fault:
// they are answers the learner or the page can act on.

/** What the hosted agent spends model tokens on. */
export const AgentUse = Schema.Literals(["turn", "beat", "grade"])
export type AgentUse = typeof AgentUse.Type

/** Why the learner's own key was refused. */
export const ByoKeyProblem = Schema.Literals(["malformed", "invalid", "expired", "forbidden", "out_of_credit"])
export type ByoKeyProblem = typeof ByoKeyProblem.Type

const byoWords: Record<ByoKeyProblem, string> = {
  malformed: "it isn't shaped like an Anthropic key",
  invalid: "Anthropic doesn't recognise it",
  expired: "it has expired",
  forbidden: "it isn't allowed to use this model",
  out_of_credit: "its account is out of credit"
}

/**
 * The learner's own model key didn't work. Nothing is ever sent with another key in its place: a silent switch to ours
 * would spend our money without anyone noticing (system design, settled 2026-12-16).
 */
export class ByoKeyRejected extends Schema.TaggedError<ByoKeyRejected, { readonly brand: unique symbol }>()(
  "ByoKeyRejected",
  { problem: ByoKeyProblem }
) {
  readonly [ErrorReporter.ignore] = true
  override get message() {
    return `Your own model key was refused: ${byoWords[this.problem]}. Nothing was sent with any other key. Fix: replace the key in Settings, or remove it to use your plan.`
  }
}

/** The learner has no key of their own and no plan that pays for our model. */
export class NotEntitled extends Schema.TaggedError<NotEntitled, { readonly brand: unique symbol }>()("NotEntitled", {
  use: AgentUse
}) {
  readonly [ErrorReporter.ignore] = true
  override get message() {
    return `The hosted tutor isn't part of this plan. Our model's ${this.use}s come with the paid plan or your own key. Fix: add your own model key in Settings, or connect your own agent, which is free.`
  }
}

/** This month's budget for our model is spent. */
export class BudgetExhausted extends Schema.TaggedError<BudgetExhausted, { readonly brand: unique symbol }>()(
  "BudgetExhausted",
  { use: AgentUse, limitTokens: Schema.Int }
) {
  readonly [ErrorReporter.ignore] = true
  override get message() {
    return `This month's hosted tutor budget of ${this.limitTokens} tokens is used up. It renews at the start of next month. Fix: add your own model key in Settings, or connect your own agent.`
  }
}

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
