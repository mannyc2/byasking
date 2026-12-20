/**
 * What billing keeps and shows: the plan, where the month's budget stands, and what each model call cost. Money is in
 * micro-cents, a millionth of a cent, so a single token's price is a whole number for nearly every model and no amount
 * is ever a float.
 */
import { DateTime, Schema } from "effect"
import { LearnerId } from "@tutor/domain"

export const PlanId = Schema.Literals(["free", "pro"])
export type PlanId = typeof PlanId.Type

export const SubscriptionStatus = Schema.Literals(["active", "trialing", "past_due", "canceled"])
export type SubscriptionStatus = typeof SubscriptionStatus.Type

export const Count = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))
export const MICRO_CENTS_PER_CENT = 1_000_000
export const MicroCents = Count.pipe(Schema.brand("MicroCents"))
export type MicroCents = typeof MicroCents.Type

/** A calendar month in UTC, as "2026-12". Budgets start over with each one. */
export const MonthKey = Schema.String.check(Schema.isPattern(/^\d{4}-(?:0[1-9]|1[0-2])$/u)).pipe(
  Schema.brand("MonthKey")
)
export type MonthKey = typeof MonthKey.Type

/** The month a budget covers, up to but not including `endsAt`. */
export const BillingPeriod = Schema.Struct({
  monthKey: MonthKey,
  startsAt: Schema.DateTimeUtcFromString,
  endsAt: Schema.DateTimeUtcFromString
})
export type BillingPeriod = typeof BillingPeriod.Type

/** The budget month `now` falls in. */
export const periodAt = (now: DateTime.Utc): BillingPeriod => {
  const startsAt = DateTime.startOf(now, "month")
  return {
    monthKey: MonthKey.make(DateTime.formatIsoDateUtc(startsAt).slice(0, 7)),
    startsAt,
    endsAt: DateTime.add(startsAt, { months: 1 })
  }
}

/** Which of our model calls spent the tokens. */
export const SpendSource = Schema.Literals(["chat", "grader", "beat_writer", "narration"])
export type SpendSource = typeof SpendSource.Type

/** The share of the budget, in percent, at which the learner is told. */
export const WARN_PERCENT = 80

/** Where a learner stands against the month's budget for our model. */
export const SpendSnapshot = Schema.Struct({
  monthKey: MonthKey,
  usedMicroCents: MicroCents,
  /** 0 on a plan that pays for none of our model. */
  capMicroCents: MicroCents,
  /** Whole percent, rounded down, so 100 always means the budget is spent. It can pass 100 by the last call's cost. */
  percentUsed: Count,
  warningAt80: Schema.Boolean,
  exhausted: Schema.Boolean,
  /** The learner's own key runs the tutor, so none of this budget is touched. */
  byoActive: Schema.Boolean
})
export type SpendSnapshot = typeof SpendSnapshot.Type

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

/** A learner's plan, as their settings page shows it. It holds no Stripe id. */
export const PlanSummary = Schema.Struct({
  plan: PlanId,
  /** Null when they never subscribed. */
  status: Schema.NullOr(SubscriptionStatus),
  /** When the paid period ends or renews. Null until Stripe says. */
  currentPeriodEnd: Schema.NullOr(Schema.DateTimeUtcFromString),
  cancelAtPeriodEnd: Schema.Boolean,
  /** Whether Stripe's portal has anything to manage for them. */
  manageable: Schema.Boolean,
  period: BillingPeriod,
  spend: SpendSnapshot
})
export type PlanSummary = typeof PlanSummary.Type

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

export const SourceUsage = Schema.Struct({
  source: SpendSource,
  calls: Count,
  inputTokens: Count,
  outputTokens: Count,
  microCents: MicroCents
})
export type SourceUsage = typeof SourceUsage.Type

/** A month's spend, by what spent it. Every source is listed, spent or not, in `SpendSource`'s order. */
export const MonthlyUsage = Schema.Struct({
  period: BillingPeriod,
  spend: SpendSnapshot,
  sources: Schema.Array(SourceUsage)
})
export type MonthlyUsage = typeof MonthlyUsage.Type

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
