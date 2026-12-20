/**
 * The calls we make to Stripe: a checkout for the paid plan and a portal to manage it. Both give back a page on
 * Stripe's own site, so no card detail ever reaches us. Plain HTTP through `HttpClient`; there is no Stripe SDK here.
 */
import { Context, Duration, Effect, Layer, Option, Schedule, Schema } from "effect"
import { SecureRandom } from "effect/crypto"
import { HttpClient, HttpClientRequest, type HttpClientResponse } from "effect/http"
import type { LearnerId } from "@tutor/domain"
import { BillingUnavailable, StripeFailed } from "./errors.ts"
import { StripeConfig, type StripeSettings } from "./stripeConfig.ts"
import { LEARNER_KEY } from "./stripeEvents.ts"

const API = "https://api.stripe.com/v1"
/** Pinned, so Stripe's changes reach us when we choose them. */
export const STRIPE_VERSION = "2025-03-31.basil"
const TIMEOUT = Duration.seconds(10)

export interface CheckoutRequest {
  readonly learnerId: LearnerId
  /** Stripe's id for them, when they subscribed before, so they don't become two customers. */
  readonly customerId: Option.Option<string>
  readonly successUrl: string
  readonly cancelUrl: string
}
export interface PortalRequest {
  readonly customerId: string
  readonly returnUrl: string
}

/** A page on Stripe's site to send the learner to. Anywhere else isn't Stripe's answer. */
export const StripePage = Schema.Struct({
  url: Schema.String.check(Schema.isPattern(/^https:\/\/(?:[a-z0-9-]+\.)*stripe\.com\//u))
})
export type StripePage = typeof StripePage.Type

const decodePage = Schema.decodeUnknownEffect(StripePage)

/** What a checkout is made of. The learner is named by our id alone: Stripe asks them for their own email and card. */
export const checkoutParams = (request: CheckoutRequest, proPriceId: string): Record<string, string> => ({
  mode: "subscription",
  "line_items[0][price]": proPriceId,
  "line_items[0][quantity]": "1",
  client_reference_id: request.learnerId,
  [`metadata[${LEARNER_KEY}]`]: request.learnerId,
  // On the subscription too, since its later events carry its metadata and not the checkout's.
  [`subscription_data[metadata][${LEARNER_KEY}]`]: request.learnerId,
  success_url: request.successUrl,
  cancel_url: request.cancelUrl,
  ...Option.match(request.customerId, { onNone: () => ({}), onSome: (customer) => ({ customer }) })
})

/** Stripe, as far as we use it. */
export class Stripe extends Context.Service<
  Stripe,
  {
    readonly createCheckoutSession: (
      request: CheckoutRequest
    ) => Effect.Effect<StripePage, BillingUnavailable | StripeFailed>
    readonly createPortalSession: (
      request: PortalRequest
    ) => Effect.Effect<StripePage, BillingUnavailable | StripeFailed>
  }
>()("@tutor/billing/stripe") {
  static readonly layer = Layer.effect(
    Stripe,
    Effect.gen(function* () {
      const config = yield* StripeConfig
      const random = yield* SecureRandom.SecureRandom
      const client = (yield* HttpClient.HttpClient).pipe(
        HttpClient.retryTransient({ times: 2, schedule: Schedule.exponential("200 millis") })
      )

      const post = Effect.fnUntraced(function* (
        operation: "checkout" | "portal",
        path: string,
        params: (settings: StripeSettings) => Record<string, string>
      ) {
        if (Option.isNone(config)) return yield* new BillingUnavailable({})
        const { secretKey } = config.value
        const request = HttpClientRequest.post(`${API}${path}`).pipe(
          HttpClientRequest.bearerToken(secretKey),
          HttpClientRequest.setHeaders({
            "stripe-version": STRIPE_VERSION,
            // The same for every retry of this one call, so a retry can't make a second session.
            "idempotency-key": yield* random.uuidV4()
          }),
          HttpClientRequest.bodyUrlParams(params(config.value))
        )
        const failed = (problem: StripeFailed["problem"], status: number | null) =>
          new StripeFailed({ operation, problem, status })
        const answer = (response: HttpClientResponse.HttpClientResponse) =>
          response.status >= 200 && response.status < 300
            ? response.json.pipe(
                Effect.flatMap(decodePage),
                Effect.mapError(() => failed("unreadable", response.status))
              )
            : Effect.fail(failed("refused", response.status))
        return yield* client.execute(request).pipe(
          Effect.timeout(TIMEOUT),
          Effect.mapError(() => failed("unreachable", null)),
          Effect.flatMap(answer)
        )
      })

      const createCheckoutSession = Effect.fn("Stripe.createCheckoutSession")((request: CheckoutRequest) =>
        post("checkout", "/checkout/sessions", ({ proPriceId }) => checkoutParams(request, proPriceId))
      )
      const createPortalSession = Effect.fn("Stripe.createPortalSession")(({ customerId, returnUrl }: PortalRequest) =>
        post("portal", "/billing_portal/sessions", () => ({ customer: customerId, return_url: returnUrl }))
      )
      return Stripe.of({ createCheckoutSession, createPortalSession })
    })
  )
}
