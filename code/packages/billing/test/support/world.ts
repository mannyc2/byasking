/** Billing on an in-memory database, with a Stripe that answers from a function and remembers what it was asked. */
import { fakeHttp } from "../../../domain/test/fakeHttp.ts"
import { DateTime, Layer, Option, Redacted } from "effect"
import { Mac, SecureRandom } from "effect/crypto"
import { LearnerId } from "@tutor/domain"
import { BillingDbMemory } from "../../src/db/memory.ts"
import { BillingRepo } from "../../src/db/repo.ts"
import { type FreeAllowance, FreeUse, ProBudget, SpendGovernance } from "../../src/governance.ts"
import type { Subscription, SubscriptionStatus } from "../../src/schema.ts"
import { Stripe } from "../../src/stripe.ts"
import { StripeConfig } from "../../src/stripeConfig.ts"
import { StripeWebhook } from "../../src/webhook.ts"

export const [ada, bob] = [LearnerId.make("lrn_ada"), LearnerId.make("lrn_bob")]
/** 2026-12-20T12:00:00Z, in seconds as Stripe counts them. */
export const NOON = 1_797_768_000
export const at = (seconds: number) => DateTime.makeUnsafe(seconds * 1000)

export const WEBHOOK_SECRET = Redacted.make("whsec_test_0123456789abcdef")
export const API_KEY = "sk_test_0123456789abcdef"
export const settings = {
  secretKey: Redacted.make(API_KEY),
  webhookSecret: WEBHOOK_SECRET,
  proPriceId: "price_pro"
}

export const CryptoTest = Mac.layerWebCrypto.pipe(Layer.provideMerge(SecureRandom.layerWebCrypto))
export const Repo = BillingRepo.layer.pipe(Layer.provide(BillingDbMemory))

/** Governance over the repo, with a monthly budget of this many micro-cents on the paid plan, and maybe something free. */
export const governed = (capMicroCents: number, free?: FreeAllowance) =>
  SpendGovernance.layer.pipe(
    Layer.provideMerge(Repo),
    Layer.provide(Layer.succeed(ProBudget, { capMicroCents })),
    Layer.provide(free === undefined ? Layer.empty : Layer.succeed(FreeUse, free))
  )

export const Webhook = StripeWebhook.layer.pipe(
  Layer.provideMerge(Repo),
  Layer.provide(StripeConfig.with(settings)),
  Layer.provideMerge(CryptoTest)
)

export const subscription = (status: SubscriptionStatus, over: Partial<Subscription> = {}): Subscription => ({
  learnerId: ada,
  customerId: "cus_ada",
  subscriptionId: "sub_1",
  status,
  currentPeriodEnd: at(NOON + 30 * 86_400),
  cancelAtPeriodEnd: false,
  asOf: at(NOON),
  ...over
})

/** Puts a learner on a subscription, as a Stripe event would. */
export const subscribe = (next: Subscription, eventId = `evt_${next.learnerId}_${next.status}`) =>
  BillingRepo.use((repo) =>
    repo.applyEvent(
      { eventId, type: "customer.subscription.updated", learnerId: Option.some(next.learnerId), occurredAt: next.asOf },
      Option.some(next)
    )
  )

export const fakeStripe = (answer: (attempt: number) => Response, config: Layer.Layer<StripeConfig>) => {
  const http = fakeHttp((_, attempt) => answer(attempt))
  const layer = Stripe.layer.pipe(Layer.provide(Layer.mergeAll(http.layer, config, SecureRandom.layerWebCrypto)))
  return { layer, asked: http.requests }
}
