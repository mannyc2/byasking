/**
 * What billing keeps and shows: the plan, where the month's budget stands, and what each model call cost. Money is in
 * micro-cents, a millionth of a cent, so a single token's price is a whole number for nearly every model and no amount
 * is ever a float.
 */
import { DateTime, Schema } from "effect"
import {
  type BillingPeriod,
  MicroCents,
  MonthKey,
  type PlanId,
  type SpendSnapshot,
  SpendSource,
  SubscriptionStatus
} from "@tutor/core/capabilities/billing"
import { LearnerId } from "@tutor/domain"

// What a learner sees of this is core's, with the contracts that serve it.
export {
  BillingPeriod,
  MicroCents,
  MonthKey,
  MonthlyUsage,
  Payer,
  PlanId,
  PlanSummary,
  SourceUsage,
  SpendSnapshot,
  SpendSource,
  SubscriptionStatus
} from "@tutor/core/capabilities/billing"

export const Count = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))
export const MICRO_CENTS_PER_CENT = 1_000_000
/** How many times our model drafts a course for an account that pays nothing. Each is a tenth of a cent or so. */
export const FREE_DRAFTS = 10
/** The budget month `now` falls in. */
export const periodAt = (now: DateTime.Utc): BillingPeriod => {
  const startsAt = DateTime.startOf(now, "month")
  return {
    monthKey: MonthKey.make(DateTime.formatIsoDateUtc(startsAt).slice(0, 7)),
    startsAt,
    endsAt: DateTime.add(startsAt, { months: 1 })
  }
}

/** The share of the budget, in percent, at which the learner is told. */
export const WARN_PERCENT = 80

/** The snapshot for what's used of a cap. With a cap of 0 there was never a budget, so none is near its end or spent. */
export const snapshotOf = (spend: {
  readonly monthKey: MonthKey
  readonly used: number
  readonly cap: number
  readonly byoActive: boolean
}): SpendSnapshot => {
  const { byoActive, cap, monthKey, used } = spend
  return {
    monthKey,
    usedMicroCents: MicroCents.make(used),
    capMicroCents: MicroCents.make(cap),
    percentUsed: cap === 0 ? 0 : Math.floor((used / cap) * 100),
    warningAt80: cap > 0 && used * 100 >= cap * WARN_PERCENT,
    exhausted: cap > 0 && used >= cap,
    byoActive
  }
}

/** One model call on our key. A call on the learner's own key is never one of these. */
export const UsageEntry = Schema.Struct({
  learnerId: LearnerId,
  source: SpendSource,
  /** Every input token the provider counted, cached ones included. */
  inputTokens: Count,
  outputTokens: Count,
  microCents: MicroCents,
  model: Schema.String,
  occurredAt: Schema.DateTimeUtcFromString
})
export type UsageEntry = typeof UsageEntry.Type

/** A learner's subscription, as Stripe last told us. */
export const Subscription = Schema.Struct({
  learnerId: LearnerId,
  customerId: Schema.String,
  subscriptionId: Schema.String,
  status: SubscriptionStatus,
  currentPeriodEnd: Schema.NullOr(Schema.DateTimeUtcFromString),
  cancelAtPeriodEnd: Schema.Boolean,
  /** When Stripe made the event this came from. An older event never overwrites a newer one. */
  asOf: Schema.DateTimeUtcFromString
})
export type Subscription = typeof Subscription.Type

/** Pro from checkout until the subscription is over. A failed payment keeps the plan but not our model's budget. */
export const planOf = (status: SubscriptionStatus | null): PlanId =>
  status === null || status === "canceled" ? "free" : "pro"

/** Whether the plan pays for our model now. */
export const isPaidUp = (status: SubscriptionStatus | null): boolean => status === "active" || status === "trialing"
