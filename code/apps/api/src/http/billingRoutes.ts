/**
 * Plans, spend, the age gate and the learner's whole export, over `@tutor/billing`. The plan and the gate answer the
 * typed API's contracts. The export is a file and Stripe's webhook has no sign-in at all, only a signature, so those two
 * are routes of their own.
 */
import { ByteSize, Effect, Layer, Option, Struct } from "effect"
import { HttpIncomingMessage, HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"
import {
  AgeGate,
  BillingRepo,
  type BillingUnavailable,
  byoKey,
  EXPORT_FILENAME,
  ExportBundler,
  noByoKey,
  SpendGovernance,
  Stripe,
  type StripeFailed,
  StripeWebhook,
  type WebhookOutcome,
  type WebhookRejected
} from "@tutor/billing"
import {
  afterSignIn,
  AlreadySubscribed,
  attestAge,
  CurrentPrincipal,
  getPlan,
  getUsage,
  KeyVault,
  NoSubscription,
  openBillingPortal,
  ParentalConsentNeeded,
  PaymentPageFailed,
  startCheckout,
  WebApp
} from "@tutor/core"
import { SignedInMiddleware } from "../auth/callers.ts"
import { problem } from "../auth/request.ts"
import { needs, noStore, settle } from "./refusals.ts"

/** Where Stripe sends the learner back to: the settings tab with the plan and their own key on it. */
const RETURN_PATH = "/settings?tab=key"
/** Far over any event Stripe sends. Anyone can post here, so no more than this is read before the signature says who. */
const MAX_WEBHOOK_SIZE = ByteSize.megabytes(1)

/** The caller, and whether the tutor runs on their own key. Only whether: the key itself is never read here. */
const payer = Effect.gen(function* () {
  const { learnerId } = yield* CurrentPrincipal
  const { configured } = yield* KeyVault.use((vault) => vault.keyStatus)
  return { learnerId, key: configured ? byoKey : noByoKey }
})

/** Stripe's own failing is logged with what it said, and the learner hears only that the page didn't open. */
const stripeFailed = (failure: StripeFailed) =>
  Effect.andThen(
    Effect.logError("Stripe refused a call", Struct.pick(failure, ["operation", "problem", "status"])),
    Effect.fail(new PaymentPageFailed({ page: failure.operation }))
  )

/** The contracts only billing can answer. */
export const BillingCapabilities = Layer.unwrap(
  Effect.gen(function* () {
    const ages = yield* AgeGate
    const governance = yield* SpendGovernance
    const repo = yield* BillingRepo
    const stripe = yield* Stripe
    const site = yield* WebApp
    const back = site.url(RETURN_PATH)

    return Layer.mergeAll(
      getPlan.layer(() => Effect.flatMap(payer, ({ key, learnerId }) => governance.plan(learnerId, key))),
      getUsage.layer(() => Effect.flatMap(payer, ({ key, learnerId }) => governance.usage(learnerId, key))),
      startCheckout.layer(
        Effect.fnUntraced(
          function* () {
            const { learnerId } = yield* CurrentPrincipal
            const age = yield* ages.current(learnerId)
            if (Option.exists(age, ({ decision }) => decision._tag === "ParentalConsentRequired")) {
              return yield* new ParentalConsentNeeded({})
            }
            const held = yield* repo.subscriptionOf(learnerId)
            if (Option.isSome(held) && held.value.status !== "canceled") {
              return yield* new AlreadySubscribed({ status: held.value.status })
            }
            const customerId = Option.map(held, (subscription) => subscription.customerId)
            return yield* stripe.createCheckoutSession({ learnerId, customerId, successUrl: back, cancelUrl: back })
          },
          Effect.catchTag("StripeFailed", stripeFailed)
        )
      ),
      openBillingPortal.layer(
        Effect.fnUntraced(
          function* () {
            const { learnerId } = yield* CurrentPrincipal
            const held = yield* repo.subscriptionOf(learnerId)
            if (Option.isNone(held)) return yield* new NoSubscription({})
            return yield* stripe.createPortalSession({ customerId: held.value.customerId, returnUrl: back })
          },
          Effect.catchTag("StripeFailed", stripeFailed)
        )
      ),
      attestAge.layer((question) =>
        Effect.flatMap(CurrentPrincipal, ({ learnerId }) => ages.attest(learnerId, question))
      )
    )
  })
)

/** GET /api/account/export.json: everything we hold about them, as a file. Needs a sign-in from the last 10 minutes. */
const ExportRoute = Layer.unwrap(
  Effect.map(ExportBundler, (bundler) =>
    HttpRouter.add(
      "GET",
      "/api/account/export.json",
      settle(
        Effect.gen(function* () {
          yield* needs("tutor:manage")
          const { key, learnerId } = yield* payer
          const { text } = yield* afterSignIn("manage")(bundler.export(learnerId, key))
          return HttpServerResponse.text(text, {
            contentType: "application/json",
            headers: {
              "cache-control": "private, no-store",
              "content-disposition": `attachment; filename="${EXPORT_FILENAME}"`,
              "x-content-type-options": "nosniff"
            }
          })
        })
      )
    )
  )
).pipe(Layer.provide(SignedInMiddleware.layer))

const webhookRefused = (error: WebhookRejected | BillingUnavailable) =>
  Effect.as(
    Effect.logWarning("A Stripe webhook was refused", {
      error: error._tag,
      ...("problem" in error ? { problem: error.problem } : {})
    }),
    error._tag === "BillingUnavailable"
      ? problem(503, error._tag, error.message)
      : problem(400, error._tag, error.message)
  )
const received = ({ result }: WebhookOutcome) =>
  HttpServerResponse.jsonUnsafe({ received: true, result }, { headers: noStore })

/**
 * POST /api/billing/webhook: Stripe's events, by signature alone. Its bytes are checked as they arrived, so nothing
 * parses them first. 400 for what isn't Stripe's; a database that fails is a 500, and Stripe sends it again.
 */
const webhookRoute = Effect.map(StripeWebhook, (webhook) =>
  HttpRouter.add(
    "POST",
    "/api/billing/webhook",
    Effect.gen(function* () {
      const request = yield* HttpServerRequest.HttpServerRequest
      const body = yield* Effect.option(request.arrayBuffer)
      if (Option.isNone(body)) return problem(413, "too_large", "That isn't a Stripe event.")
      return yield* webhook
        .receive(Option.fromNullishOr(request.headers["stripe-signature"]), new Uint8Array(body.value))
        .pipe(Effect.map(received), Effect.catch(webhookRefused))
    }).pipe(Effect.provideService(HttpIncomingMessage.MaxBodySize, MAX_WEBHOOK_SIZE))
  )
)

/** The export, and Stripe's webhook. */
export const BillingRoutes = Layer.merge(ExportRoute, Layer.unwrap(webhookRoute))
