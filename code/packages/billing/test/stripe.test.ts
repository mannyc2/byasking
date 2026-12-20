import { describe, expect, it } from "@effect/vitest"
import { DateTime, Effect, Fiber, Layer, Option, Redacted } from "effect"
import { TestClock } from "effect/testing"
import { BillingRepo } from "../src/db/repo.ts"
import { Stripe, STRIPE_VERSION } from "../src/stripe.ts"
import { StripeConfig } from "../src/stripeConfig.ts"
import { parseSignatureHeader, signPayload, verifySignature } from "../src/stripeSignature.ts"
import { statusOf } from "../src/stripeEvents.ts"
import { KnownLearner, StripeWebhook } from "../src/webhook.ts"
import {
  ada,
  API_KEY,
  bob,
  CryptoTest,
  fakeStripe,
  NOON,
  Repo,
  settings,
  Webhook,
  WEBHOOK_SECRET
} from "./support/world.ts"

const bytes = (text: string) => new TextEncoder().encode(text)
const atNoon = TestClock.setTime(NOON * 1000)

describe("verifySignature", () => {
  const body = bytes('{"id":"evt_1"}')
  const check = (header: string | undefined, over = body) =>
    verifySignature(WEBHOOK_SECRET, Option.fromUndefinedOr(header), over)
  const problem = (header: string | undefined, over = body) =>
    Effect.map(Effect.flip(check(header, over)), (error) => error.problem)

  it.effect("passes what Stripe signed, as the documented scheme signs it", () =>
    Effect.gen(function* () {
      yield* atNoon
      const header = yield* signPayload(WEBHOOK_SECRET, NOON, body)
      // Worked out apart from our code, with node's own HMAC.
      const { createHmac } = yield* Effect.promise(() => import("node:crypto"))
      const expected = createHmac("sha256", Redacted.value(WEBHOOK_SECRET))
        .update(`${NOON}.`)
        .update(body)
        .digest("hex")
      expect(header).toBe(`t=${NOON},v1=${expected}`)
      yield* check(header)
    }).pipe(Effect.provide(CryptoTest))
  )

  it.effect("refuses a forged signature, a changed body, a changed time and another secret", () =>
    Effect.gen(function* () {
      yield* atNoon
      const header = yield* signPayload(WEBHOOK_SECRET, NOON, body)
      expect(yield* problem(`t=${NOON},v1=${"ab".repeat(32)}`)).toBe("forged")
      expect(yield* problem(header, bytes('{"id":"evt_2"}'))).toBe("forged")
      expect(yield* problem(header.replace(`t=${NOON}`, `t=${NOON + 1}`))).toBe("forged")
      expect(yield* problem(yield* signPayload(Redacted.make("whsec_other"), NOON, body))).toBe("forged")
    }).pipe(Effect.provide(CryptoTest))
  )

  it.effect("takes an event up to five minutes from now, and refuses it after", () =>
    Effect.gen(function* () {
      const header = yield* signPayload(WEBHOOK_SECRET, NOON, body)
      for (const seconds of [0, 300, -300]) {
        yield* TestClock.setTime((NOON + seconds) * 1000)
        yield* check(header)
      }
      for (const seconds of [301, 86_400, -301]) {
        yield* TestClock.setTime((NOON + seconds) * 1000)
        expect(yield* problem(header), String(seconds)).toBe("stale")
      }
    }).pipe(Effect.provide(CryptoTest))
  )

  it.effect("takes any of several v1 signatures, as while a secret is replaced, and no other scheme", () =>
    Effect.gen(function* () {
      yield* atNoon
      const tag = (yield* signPayload(WEBHOOK_SECRET, NOON, body)).split("v1=")[1]
      yield* check(`t=${NOON},v1=${"cd".repeat(32)},v1=${tag}`)
      expect(yield* problem(`t=${NOON},v0=${tag}`)).toBe("malformed_signature")
      // A short prefix of the right tag is still the wrong tag.
      expect(yield* problem(`t=${NOON},v1=${tag?.slice(0, 32)}`)).toBe("forged")
    }).pipe(Effect.provide(CryptoTest))
  )

  it.effect("refuses a missing or malformed header", () =>
    Effect.gen(function* () {
      yield* atNoon
      expect(yield* problem(undefined)).toBe("missing_signature")
      for (const header of ["", "t=1", "v1=abcd", "t=now,v1=abcd", `t=1,t=2,v1=abcd`, "t=1,v1=xyz", "t=-1,v1=abcd"]) {
        expect(yield* problem(header), header).toBe("malformed_signature")
      }
      expect(Option.isNone(parseSignatureHeader("nonsense"))).toBe(true)
    }).pipe(Effect.provide(CryptoTest))
  )
})

interface EventOver {
  readonly id?: string
  readonly created?: number
  readonly object?: object
}
const subscriptionEvent = (
  type: "updated" | "deleted",
  { created = NOON, id = `evt_${type}`, object }: EventOver = {}
) => ({
  id,
  type: `customer.subscription.${type}`,
  created,
  data: {
    object: {
      id: "sub_1",
      customer: "cus_ada",
      status: "active",
      cancel_at_period_end: false,
      items: { data: [{ current_period_end: NOON + 86_400 }] },
      metadata: { learner_id: ada },
      ...object
    }
  }
})
const checkout = ({ created = NOON, id = "evt_checkout", object }: EventOver = {}) => ({
  id,
  type: "checkout.session.completed",
  created,
  data: {
    object: {
      customer: "cus_ada",
      subscription: "sub_1",
      client_reference_id: ada,
      payment_status: "paid",
      metadata: { learner_id: ada },
      ...object
    }
  }
})
const paymentFailed = ({ created = NOON, id = "evt_failed", object }: EventOver = {}) => ({
  id,
  type: "invoice.payment_failed",
  created,
  data: { object: { customer: "cus_ada", parent: { subscription_details: { subscription: "sub_1" } }, ...object } }
})

/** Signs an event now, as Stripe would, and delivers it. */
const deliver = (event: object) =>
  Effect.gen(function* () {
    yield* atNoon
    const body = bytes(JSON.stringify(event))
    const signature = yield* signPayload(WEBHOOK_SECRET, NOON, body)
    const { result } = yield* StripeWebhook.use((webhook) => webhook.receive(Option.some(signature), body))
    return result
  })
const held = (learnerId = ada) =>
  Effect.map(
    BillingRepo.use((repo) => repo.subscriptionOf(learnerId)),
    Option.getOrUndefined
  )

describe("StripeWebhook", () => {
  it.effect("starts the plan on checkout, and fills it in from the subscription's own event", () =>
    Effect.gen(function* () {
      expect(yield* deliver(checkout())).toBe("applied")
      expect(yield* held()).toMatchObject({ status: "active", customerId: "cus_ada", currentPeriodEnd: null })
      expect(yield* deliver(subscriptionEvent("updated"))).toBe("applied")
      const { currentPeriodEnd } = (yield* held())!
      expect(currentPeriodEnd && DateTime.toEpochMillis(currentPeriodEnd)).toBe((NOON + 86_400) * 1000)
      expect(yield* held(bob)).toBeUndefined()
    }).pipe(Effect.provide(Webhook))
  )

  it.effect("changes nothing the second time an event comes, even one after another took its place", () =>
    Effect.gen(function* () {
      expect(yield* deliver(checkout())).toBe("applied")
      expect(yield* deliver(checkout())).toBe("duplicate")
      const canceled = subscriptionEvent("deleted", { created: NOON + 1 })
      expect(yield* deliver(canceled)).toBe("applied")
      expect(yield* deliver(checkout())).toBe("duplicate")
      expect(yield* held()).toMatchObject({ status: "canceled" })
    }).pipe(Effect.provide(Webhook))
  )

  it.effect("applies an event delivered many times at once only once", () =>
    Effect.gen(function* () {
      const results = yield* Effect.all(
        Array.from({ length: 8 }, () => deliver(checkout())),
        { concurrency: "unbounded" }
      )
      expect(results.filter((result) => result === "applied")).toHaveLength(1)
      expect(results.filter((result) => result === "duplicate")).toHaveLength(7)
    }).pipe(Effect.provide(Webhook))
  )

  it.effect("drops an event older than what it knows, and never revives a subscription that ended", () =>
    Effect.gen(function* () {
      yield* deliver(checkout())
      yield* deliver(subscriptionEvent("deleted", { created: NOON + 10 }))
      expect(yield* deliver(subscriptionEvent("updated", { id: "evt_late", created: NOON + 5 }))).toBe("ignored")
      expect(yield* deliver(subscriptionEvent("updated", { id: "evt_same", created: NOON + 10 }))).toBe("ignored")
      expect(yield* held()).toMatchObject({ status: "canceled" })
      // Subscribing again is another subscription, so it counts.
      const again = checkout({ id: "evt_again", created: NOON + 20, object: { subscription: "sub_2" } })
      expect(yield* deliver(again)).toBe("applied")
      expect(yield* held()).toMatchObject({ status: "active", subscriptionId: "sub_2" })
      // And the old one's last words don't end the new one.
      expect(yield* deliver(subscriptionEvent("deleted", { id: "evt_old", created: NOON + 30 }))).toBe("ignored")
      expect(yield* held()).toMatchObject({ status: "active", subscriptionId: "sub_2" })
    }).pipe(Effect.provide(Webhook))
  )

  it.effect("pauses the plan on a failed payment and resumes it once paid", () =>
    Effect.gen(function* () {
      expect(yield* deliver(paymentFailed({ id: "evt_early" }))).toBe("ignored")
      yield* deliver(checkout())
      expect(yield* deliver(paymentFailed({ created: NOON + 1 }))).toBe("applied")
      expect(yield* held()).toMatchObject({ status: "past_due" })
      yield* deliver(subscriptionEvent("updated", { created: NOON + 2 }))
      expect(yield* held()).toMatchObject({ status: "active" })
      const other = { parent: { subscription_details: { subscription: "sub_other" } } }
      expect(yield* deliver(paymentFailed({ id: "evt_other", created: NOON + 3, object: other }))).toBe("ignored")
    }).pipe(Effect.provide(Webhook))
  )

  it.effect("finds the learner by customer when an event doesn't name them, and ignores strangers", () =>
    Effect.gen(function* () {
      yield* deliver(checkout())
      const unnamed = subscriptionEvent("updated", {
        created: NOON + 1,
        object: { metadata: {}, cancel_at_period_end: true }
      })
      expect(yield* deliver(unnamed)).toBe("applied")
      expect(yield* held()).toMatchObject({ cancelAtPeriodEnd: true })
      const stranger = subscriptionEvent("updated", { id: "evt_s", object: { customer: "cus_x", metadata: {} } })
      expect(yield* deliver(stranger)).toBe("ignored")
      expect(yield* deliver({ id: "evt_ping", type: "customer.created", created: NOON, data: {} })).toBe("ignored")
      expect(yield* deliver({ id: "evt_ping", type: "customer.created", created: NOON, data: {} })).toBe("duplicate")
    }).pipe(Effect.provide(Webhook))
  )

  it.effect("writes nothing down again for a learner whose account is gone", () =>
    Effect.gen(function* () {
      expect(yield* deliver(checkout())).toBe("ignored")
      expect(yield* deliver(subscriptionEvent("updated", { created: NOON + 1 }))).toBe("ignored")
      expect(yield* held()).toBeUndefined()
    }).pipe(Effect.provide(Webhook.pipe(Layer.provide(Layer.succeed(KnownLearner, () => Effect.succeed(false))))))
  )

  it.effect("reads nothing of a body it can't verify, and refuses a signed one that isn't an event", () =>
    Effect.gen(function* () {
      yield* atNoon
      const body = bytes(JSON.stringify(checkout()))
      const receive = (signature: string, sent: Uint8Array) =>
        StripeWebhook.use((webhook) => Effect.flip(webhook.receive(Option.some(signature), sent)))
      expect(yield* receive(`t=${NOON},v1=${"00".repeat(32)}`, body)).toMatchObject({ problem: "forged" })
      expect(yield* held()).toBeUndefined()
      expect(yield* BillingRepo.use((repo) => repo.hasEvent("evt_checkout"))).toBe(false)
      for (const text of ["not json", "{}", JSON.stringify({ ...checkout(), data: { object: 1 } })]) {
        const signed = yield* signPayload(WEBHOOK_SECRET, NOON, bytes(text))
        expect(yield* receive(signed, bytes(text)), text).toMatchObject({ problem: "unreadable" })
      }
    }).pipe(Effect.provide(Webhook))
  )

  it.effect("takes nothing on a stage without Stripe", () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(StripeWebhook.use((webhook) => webhook.receive(Option.none(), bytes("{}"))))
      expect(error._tag).toBe("BillingUnavailable")
    }).pipe(
      Effect.provide(StripeWebhook.layer.pipe(Layer.provide(Layer.mergeAll(Repo, StripeConfig.none, CryptoTest))))
    )
  )

  it("reads an unknown status as unpaid", () => {
    expect(["active", "trialing", "canceled", "incomplete_expired"].map(statusOf)).toEqual([
      "active",
      "trialing",
      "canceled",
      "canceled"
    ])
    for (const status of ["past_due", "unpaid", "incomplete", "paused", "new_one"])
      expect(statusOf(status)).toBe("past_due")
  })
})

describe("Stripe", () => {
  const page = () => Response.json({ id: "cs_1", url: "https://checkout.stripe.com/c/pay/cs_1" })
  const request = {
    learnerId: ada,
    customerId: Option.none<string>(),
    successUrl: "https://tutor.test/settings?tab=plan&checkout=done",
    cancelUrl: "https://tutor.test/settings?tab=plan"
  }

  it.effect("starts a checkout that names the learner by our id alone", () =>
    Effect.gen(function* () {
      const stripe = fakeStripe(page, StripeConfig.with(settings))
      const { url } = yield* Stripe.use((s) => s.createCheckoutSession(request)).pipe(Effect.provide(stripe.layer))
      expect(url).toBe("https://checkout.stripe.com/c/pay/cs_1")
      const [sent] = stripe.asked
      expect(sent?.url).toBe("https://api.stripe.com/v1/checkout/sessions")
      expect(sent?.headers.get("authorization")).toBe(`Bearer ${API_KEY}`)
      expect(sent?.headers.get("stripe-version")).toBe(STRIPE_VERSION)
      expect(Object.fromEntries(sent!.form)).toEqual({
        mode: "subscription",
        "line_items[0][price]": "price_pro",
        "line_items[0][quantity]": "1",
        client_reference_id: ada,
        "metadata[learner_id]": ada,
        "subscription_data[metadata][learner_id]": ada,
        success_url: request.successUrl,
        cancel_url: request.cancelUrl
      })
    })
  )

  it.effect("keeps one customer for a learner who comes back, and opens their portal", () =>
    Effect.gen(function* () {
      const stripe = fakeStripe(page, StripeConfig.with(settings))
      yield* Stripe.use((s) =>
        Effect.andThen(
          s.createCheckoutSession({ ...request, customerId: Option.some("cus_ada") }),
          s.createPortalSession({ customerId: "cus_ada", returnUrl: "https://tutor.test/settings" })
        )
      ).pipe(Effect.provide(stripe.layer))
      expect(stripe.asked[0]?.form.get("customer")).toBe("cus_ada")
      expect(stripe.asked[1]?.url).toBe("https://api.stripe.com/v1/billing_portal/sessions")
      expect(Object.fromEntries(stripe.asked[1]!.form)).toEqual({
        customer: "cus_ada",
        return_url: "https://tutor.test/settings"
      })
    })
  )

  it.effect("retries a passing failure under the same idempotency key", () =>
    Effect.gen(function* () {
      const stripe = fakeStripe(
        (attempt) => (attempt === 1 ? new Response(null, { status: 503 }) : page()),
        StripeConfig.with(settings)
      )
      const fiber = yield* Effect.forkChild(
        Stripe.use((s) => s.createCheckoutSession(request)).pipe(Effect.provide(stripe.layer))
      )
      yield* TestClock.adjust("5 seconds")
      yield* Fiber.join(fiber)
      const keys = stripe.asked.map(({ headers }) => headers.get("idempotency-key"))
      expect(keys).toHaveLength(2)
      expect(new Set(keys).size).toBe(1)
    })
  )

  it.effect("fails without Stripe's words, and never sends the learner anywhere but Stripe", () =>
    Effect.gen(function* () {
      const failing = (answer: () => Response) => {
        const stripe = fakeStripe(answer, StripeConfig.with(settings))
        return Effect.flip(Stripe.use((s) => s.createCheckoutSession(request)).pipe(Effect.provide(stripe.layer)))
      }
      const refused = yield* failing(() => Response.json({ error: { message: "No such price" } }, { status: 400 }))
      expect(refused).toMatchObject({ _tag: "StripeFailed", problem: "refused", status: 400 })
      expect(refused.message).not.toContain("No such price")
      for (const url of ["https://evil.test/pay", "https://stripe.com.evil.test/", "http://checkout.stripe.com/x"]) {
        expect(yield* failing(() => Response.json({ url })), url).toMatchObject({ problem: "unreadable" })
      }
    })
  )

  it.effect("says billing isn't set up where there is no key, and asks Stripe nothing", () =>
    Effect.gen(function* () {
      const stripe = fakeStripe(page, StripeConfig.none)
      const error = yield* Effect.flip(
        Stripe.use((s) => s.createCheckoutSession(request)).pipe(Effect.provide(stripe.layer))
      )
      expect(error._tag).toBe("BillingUnavailable")
      expect(stripe.asked).toEqual([])
    })
  )
})
