/** Billing in memory, and what a learner leaves in it: a plan, a month's spend and an age answer. */
import { DateTime, Effect, Layer, Option } from "effect"
import { BillingRepo, MicroCents, MonthKey } from "@tutor/billing"
import { BillingDbMemory } from "@tutor/billing/db/memory"
import type { LearnerId } from "@tutor/domain"

export const BillingMemory = BillingRepo.layer.pipe(Layer.provide(BillingDbMemory))

/** Puts the learner on the paid plan, with spend this month and an age answer, as using the tutor would. */
export const seedBilling = Effect.fn("seedBilling")(function* (learnerId: LearnerId) {
  const repo = yield* BillingRepo
  const now = yield* DateTime.now
  const event = { eventId: `evt_${learnerId}`, type: "customer.subscription.updated", occurredAt: now }
  yield* repo.applyEvent(
    { ...event, learnerId: Option.some(learnerId) },
    Option.some({
      learnerId,
      customerId: `cus_${learnerId}`,
      subscriptionId: `sub_${learnerId}`,
      status: "active",
      currentPeriodEnd: now,
      cancelAtPeriodEnd: false,
      asOf: now
    })
  )
  yield* repo.addUsage(
    {
      learnerId,
      source: "chat",
      inputTokens: 1000,
      outputTokens: 10,
      microCents: MicroCents.make(10_500),
      model: "claude-haiku-5-5",
      occurredAt: now
    },
    { free: false }
  )
  yield* repo.saveAttestation(learnerId, {
    decision: { _tag: "Allowed", countryCode: "US", consentAge: 13 },
    decidedAt: now
  })
})

/** What billing still holds about the learner this month: nothing, once their account is deleted. */
export const billingOf = Effect.fn("billingOf")(function* (learnerId: LearnerId) {
  const repo = yield* BillingRepo
  const monthKey = MonthKey.make(DateTime.formatIsoDateUtc(yield* DateTime.now).slice(0, 7))
  return {
    subscription: Option.isSome(yield* repo.subscriptionOf(learnerId)),
    usage: (yield* repo.monthUsage(learnerId, monthKey)).length,
    attestation: Option.isSome(yield* repo.attestationOf(learnerId))
  }
})

export const NO_BILLING = { subscription: false, usage: 0, attestation: false }
export const SEEDED_BILLING = { subscription: true, usage: 1, attestation: true }
