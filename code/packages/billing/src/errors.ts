import { DateTime, ErrorReporter, Schema } from "effect"
import { SubscriptionStatus } from "./schema.ts"

// What billing and the hosted tutor refuse. Each message reads `<what>. <why>. Fix: <step>`, and none is reported as a
// fault: they are answers the learner or the page can act on.

/** What the hosted tutor spends model tokens on. */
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

/** The learner has no key of their own and no plan that pays for our model now. */
export class NotEntitled extends Schema.TaggedError<NotEntitled, { readonly brand: unique symbol }>()("NotEntitled", {
  use: AgentUse,
  /** Their subscription, when they have one that isn't paid up. */
  status: Schema.optionalKey(SubscriptionStatus)
}) {
  readonly [ErrorReporter.ignore] = true
  override get message() {
    return this.status === "past_due"
      ? `Your last payment didn't go through. Our model's ${this.use}s are paused until it does. Fix: update your card in Settings, or add your own model key.`
      : `The hosted tutor isn't part of this plan. Our model's ${this.use}s come with the paid plan or your own key. Fix: add your own model key in Settings, or connect your own agent, which is free.`
  }
}

/** The month's budget for our model is spent. */
export class BudgetExhausted extends Schema.TaggedError<BudgetExhausted, { readonly brand: unique symbol }>()(
  "BudgetExhausted",
  {
    use: AgentUse,
    /** The budget, where it is counted in tokens. */
    limitTokens: Schema.optionalKey(Schema.Finite),
    /** The budget, where it is counted in money. */
    capMicroCents: Schema.optionalKey(Schema.Finite),
    /** When the next budget starts. */
    resetsAt: Schema.optionalKey(Schema.DateTimeUtcFromString)
  }
) {
  readonly [ErrorReporter.ignore] = true
  override get message() {
    const starts =
      this.resetsAt === undefined
        ? "it starts over next month"
        : `it starts over on ${DateTime.formatIsoDateUtc(this.resetsAt)}`
    return `This month's budget for our model is used up. No more ${this.use}s can run on it until ${starts}. Fix: add your own model key in Settings to go on now, or come back then.`
  }
}

/** This stage has no Stripe keys, so nothing here can be bought. */
export class BillingUnavailable extends Schema.TaggedError<BillingUnavailable, { readonly brand: unique symbol }>()(
  "BillingUnavailable",
  {}
) {
  readonly [ErrorReporter.ignore] = true
  override get message() {
    return "Plans can't be bought here yet. Billing isn't set up on this server. Fix: use your own model key, or connect your own agent, which is free."
  }
}

/** Stripe didn't do what was asked. Reported, since it is ours or Stripe's to put right. */
export class StripeFailed extends Schema.TaggedError<StripeFailed, { readonly brand: unique symbol }>()(
  "StripeFailed",
  {
    operation: Schema.Literals(["checkout", "portal"]),
    problem: Schema.Literals(["unreachable", "refused", "unreadable"]),
    /** Stripe's status, when it answered. Its words stay in our logs. */
    status: Schema.NullOr(Schema.Int)
  }
) {
  override get message() {
    return `The ${this.operation} page didn't open. Our payment provider didn't answer as expected. Fix: try again in a moment; nothing was charged.`
  }
}

/** The portal manages a subscription, and the learner has none. */
export class NoSubscription extends Schema.TaggedError<NoSubscription, { readonly brand: unique symbol }>()(
  "NoSubscription",
  {}
) {
  readonly [ErrorReporter.ignore] = true
  override get message() {
    return "There is no subscription to manage. You're on the free plan. Fix: start the paid plan first."
  }
}

/** The learner already pays, so a second checkout would charge them twice. */
export class AlreadySubscribed extends Schema.TaggedError<AlreadySubscribed, { readonly brand: unique symbol }>()(
  "AlreadySubscribed",
  { status: SubscriptionStatus }
) {
  readonly [ErrorReporter.ignore] = true
  override get message() {
    return "You already have the paid plan. A second checkout would charge you twice. Fix: open Manage billing to change it."
  }
}

/** A webhook that isn't provably Stripe's, or is too old to trust. Nothing in it was read. */
export class WebhookRejected extends Schema.TaggedError<WebhookRejected, { readonly brand: unique symbol }>()(
  "WebhookRejected",
  { problem: Schema.Literals(["missing_signature", "malformed_signature", "stale", "forged", "unreadable"]) }
) {
  readonly [ErrorReporter.ignore] = true
  override get message() {
    return `The webhook was refused: ${this.problem.replace("_", " ")}. Only a fresh event signed with this endpoint's secret is taken. Fix: check the signing secret, then resend it from Stripe.`
  }
}
