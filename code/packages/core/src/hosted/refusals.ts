/**
 * Why a call that spends model tokens couldn't run: nobody pays for it, the month's budget is spent, the learner's own
 * key was refused, or the model gave no answer. Billing and the hosted tutor refuse with these, and a contract declares
 * them. Each message reads `<what>. <why>. Fix: <step>`, and none is reported as a fault.
 */
import { DateTime, Schema } from "effect"
import { Refusal } from "@tutor/domain"
import * as HttpApiSchema from "effect/http-api/HttpApiSchema"
import { SubscriptionStatus } from "../capabilities/billing.ts"

/** What the hosted tutor spends model tokens on. */
export const AgentUse = Schema.Literals(["turn", "beat", "grade", "draft"])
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
export class ByoKeyRejected extends Refusal<ByoKeyRejected, { readonly brand: unique symbol }>()(
  "ByoKeyRejected",
  { problem: ByoKeyProblem },
  ({ problem }) =>
    `Your own model key was refused: ${byoWords[problem]}. Nothing was sent with any other key. Fix: replace the key in Settings, or remove it to use your plan.`
) {}

/** The learner has no key of their own, no plan that pays for our model now, and nothing free left. */
export class NotEntitled extends Refusal<NotEntitled, { readonly brand: unique symbol }>()(
  "NotEntitled",
  {
    use: AgentUse,
    /** Their subscription, when they have one that isn't paid up. */
    status: Schema.optionalKey(SubscriptionStatus),
    /** They had it free, and have used it. */
    freeUsed: Schema.optionalKey(Schema.Boolean)
  },
  ({ freeUsed, status, use }) => {
    if (status === "past_due") {
      return `Your last payment didn't go through. Our model's ${use}s are paused until it does. Fix: update your card in Settings, or add your own model key.`
    }
    const what =
      freeUsed !== true
        ? "The hosted tutor isn't part of this plan"
        : use === "draft"
          ? "Your free course drafts are used up"
          : "Your free lesson is used up"
    return `${what}. Our model's ${use}s come with the paid plan or your own key. Fix: add your own model key in Settings, or connect your own agent, which is free.`
  }
) {}

/** The month's budget for our model is spent. */
export class BudgetExhausted extends Refusal<BudgetExhausted, { readonly brand: unique symbol }>()(
  "BudgetExhausted",
  {
    use: AgentUse,
    /** The budget, in micro-cents. */
    capMicroCents: Schema.optionalKey(Schema.Finite),
    /** When the next budget starts. */
    resetsAt: Schema.optionalKey(Schema.DateTimeUtcFromString)
  },
  (refused) => {
    const starts =
      refused.resetsAt === undefined
        ? "it starts over next month"
        : `it starts over on ${DateTime.formatIsoDateUtc(refused.resetsAt)}`
    return `This month's budget for our model is used up. No more ${refused.use}s can run on it until ${starts}. Fix: add your own model key in Settings to go on now, or come back then.`
  }
) {}

/** The model didn't answer, took too long, or answered with something that couldn't be used. */
export class ModelUnavailable extends Refusal<ModelUnavailable, { readonly brand: unique symbol }>()(
  "ModelUnavailable",
  {},
  () => "The model gave no answer we could use. Nothing was changed. Fix: try again in a moment."
) {}

/** The refusals of a call that spends model tokens, with the HTTP status each answers as. */
export const ModelRefused = {
  NotEntitled: NotEntitled.pipe(HttpApiSchema.status(402)),
  BudgetExhausted: BudgetExhausted.pipe(HttpApiSchema.status(402)),
  ByoKeyRejected: ByoKeyRejected.pipe(HttpApiSchema.status(422)),
  ModelUnavailable: ModelUnavailable.pipe(HttpApiSchema.status(503))
} as const
