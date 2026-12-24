/**
 * The Stripe events we act on, and what each one does to a learner's subscription. Pure: the webhook verifies, looks
 * the learner up and stores, and everything that could be got wrong about order and ownership is decided here.
 */
import { DateTime, Option, Schema } from "effect"
import { LearnerId } from "@tutor/domain"
import type { Subscription, SubscriptionStatus } from "./schema.ts"

const opt = Schema.optionalKey
const maybe = <S extends Schema.Constraint>(schema: S) => opt(Schema.NullOr(schema))
const Seconds = Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 100_000_000_000 }))
/** Stripe gives an id, or the whole object where an endpoint expands it. */
const Ref = Schema.Union([Schema.String, Schema.Struct({ id: Schema.String })])
const idOf = (ref: typeof Ref.Type | null | undefined): Option.Option<string> =>
  Option.map(Option.fromNullishOr(ref), (found) => (typeof found === "string" ? found : found.id))
const Metadata = maybe(Schema.Record(Schema.String, Schema.String))

/** The metadata key that names our learner on everything we make in Stripe. */
export const LEARNER_KEY = "learner_id"

const CheckoutSession = Schema.Struct({
  customer: maybe(Ref),
  subscription: maybe(Ref),
  client_reference_id: maybe(Schema.String),
  payment_status: opt(Schema.String),
  metadata: Metadata
})
const StripeSubscription = Schema.Struct({
  id: Schema.String,
  customer: Ref,
  status: Schema.String,
  cancel_at_period_end: opt(Schema.Boolean),
  // API versions from 2025-03-31 moved the period's end onto each item.
  current_period_end: maybe(Seconds),
  items: opt(Schema.Struct({ data: Schema.Array(Schema.Struct({ current_period_end: maybe(Seconds) })) })),
  metadata: Metadata
})
const Invoice = Schema.Struct({
  customer: maybe(Ref),
  subscription: maybe(Ref),
  // Where those same API versions keep the invoice's subscription.
  parent: maybe(Schema.Struct({ subscription_details: maybe(Schema.Struct({ subscription: maybe(Ref) })) }))
})

const eventOf = <const T extends string, S extends Schema.Constraint>(type: T, object: S) =>
  Schema.Struct({
    id: Schema.String,
    type: Schema.Literal(type),
    created: Seconds,
    data: Schema.Struct({ object })
  })
/** The four events that change a plan. */
export const PlanEvent = Schema.Union([
  eventOf("checkout.session.completed", CheckoutSession),
  eventOf("customer.subscription.updated", StripeSubscription),
  eventOf("customer.subscription.deleted", StripeSubscription),
  eventOf("invoice.payment_failed", Invoice)
])
export type PlanEvent = typeof PlanEvent.Type

/** What every event has, read first so one we don't act on is still recorded and answered. */
export const AnyEvent = Schema.Struct({ id: Schema.String, type: Schema.String, created: Seconds })
export type AnyEvent = typeof AnyEvent.Type

export const PLAN_EVENTS: ReadonlyArray<string> = [
  "checkout.session.completed",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "invoice.payment_failed"
] satisfies ReadonlyArray<PlanEvent["type"]>

const decodeLearner = Schema.decodeUnknownOption(LearnerId)

/** Who an event says it is about: our own id, which we put there, or else Stripe's customer. */
export const subjectOf = (event: PlanEvent) => {
  const { object } = event.data
  const named =
    "client_reference_id" in object
      ? (object.client_reference_id ?? object.metadata?.[LEARNER_KEY])
      : "metadata" in object
        ? object.metadata?.[LEARNER_KEY]
        : undefined
  return { learnerId: decodeLearner(named), customerId: idOf(object.customer) }
}

/** Stripe's statuses as ours. Anything unpaid or unknown is `past_due`, which pays for nothing. */
export const statusOf = (status: string): SubscriptionStatus => {
  switch (status) {
    case "active":
    case "trialing":
    case "canceled":
      return status
    case "incomplete_expired":
      return "canceled"
    default:
      return "past_due"
  }
}

const at = (seconds: number) => DateTime.makeUnsafe(seconds * 1000)

const periodEndOf = (subscription: typeof StripeSubscription.Type): DateTime.Utc | null => {
  const ends = [
    subscription.current_period_end,
    ...(subscription.items?.data.map((item) => item.current_period_end) ?? [])
  ].filter((end) => typeof end === "number")
  return ends.length === 0 ? null : at(Math.max(...ends))
}

/**
 * The subscription after an event, or none when it changes nothing. Stripe may send events late, twice or out of order,
 * so an event is dropped when it is older than what we have, when it would revive a subscription that ended, or when it
 * is about an earlier subscription than the one the learner pays for now.
 */
export const applyPlanEvent = (
  current: Option.Option<Subscription>,
  learnerId: LearnerId,
  event: PlanEvent
): Option.Option<Subscription> => {
  const asOf = at(event.created)
  const held = Option.getOrUndefined(current)
  const about = (subscriptionId: string): boolean => {
    if (held === undefined) return true
    if (DateTime.isLessThan(asOf, held.asOf)) return false
    // A subscription that ended stays ended, and one still running isn't replaced by news of another.
    return held.subscriptionId === subscriptionId ? held.status !== "canceled" : held.status === "canceled"
  }

  switch (event.type) {
    case "checkout.session.completed": {
      const { customer, payment_status, subscription } = event.data.object
      const ids = Option.all([idOf(customer), idOf(subscription)])
      if (Option.isNone(ids)) return Option.none()
      const [customerId, subscriptionId] = ids.value
      // The subscription's own event says more than the checkout's, so when it came first it stays.
      if (!about(subscriptionId) || held?.subscriptionId === subscriptionId) return Option.none()
      return Option.some({
        learnerId,
        customerId,
        subscriptionId,
        status: payment_status === "unpaid" ? "past_due" : "active",
        currentPeriodEnd: null,
        cancelAtPeriodEnd: false,
        asOf
      })
    }
    case "customer.subscription.updated":
    case "customer.subscription.deleted": {
      const { object } = event.data
      if (!about(object.id)) return Option.none()
      return Option.some({
        learnerId,
        customerId: Option.getOrElse(idOf(object.customer), () => ""),
        subscriptionId: object.id,
        status: event.type === "customer.subscription.deleted" ? "canceled" : statusOf(object.status),
        currentPeriodEnd: periodEndOf(object),
        cancelAtPeriodEnd: object.cancel_at_period_end ?? false,
        asOf
      })
    }
    case "invoice.payment_failed": {
      const { parent, subscription } = event.data.object
      const failed = idOf(subscription ?? parent?.subscription_details?.subscription)
      // An invoice alone can't start a plan, so one for a subscription we don't hold changes nothing.
      if (held === undefined || Option.isNone(failed) || failed.value !== held.subscriptionId) return Option.none()
      return about(failed.value) ? Option.some({ ...held, status: "past_due", asOf }) : Option.none()
    }
  }
}
