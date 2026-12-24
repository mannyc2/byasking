import { Schema } from "effect"
import { Refusal } from "@tutor/domain"

export { AlreadySubscribed, BillingUnavailable, NoSubscription } from "@tutor/core/capabilities/billing"
export { AgentUse, BudgetExhausted, ByoKeyProblem, ByoKeyRejected, NotEntitled } from "@tutor/core/hosted/refusals"

// What billing and the hosted tutor refuse. Each message reads `<what>. <why>. Fix: <step>`, and none is reported as a
// fault: they are answers the learner or the page can act on.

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

/** A webhook that isn't provably Stripe's, or is too old to trust. Nothing in it was read. */
export class WebhookRejected extends Refusal<WebhookRejected, { readonly brand: unique symbol }>()(
  "WebhookRejected",
  { problem: Schema.Literals(["missing_signature", "malformed_signature", "stale", "forged", "unreadable"]) },
  ({ problem }) =>
    `The webhook was refused: ${problem.replace("_", " ")}. Only a fresh event signed with this endpoint's secret is taken. Fix: check the signing secret, then resend it from Stripe.`
) {}
