/**
 * Plans, spend, the age gate and the learner's whole export. Every call here is the signed-in learner's, from the
 * tutor's own pages, except Stripe's webhook: that one has no cookie to check, and is trusted only for its signature.
 */
import { ByteSize, Effect, Layer, Option, Schema } from "effect"
import { HttpIncomingMessage, HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"
import {
  AgeAttestation,
  AgeGate,
  AgeQuestion,
  AlreadySubscribed,
  BillingRepo,
  BillingUnavailable,
  byoKey,
  EXPORT_FILENAME,
  ExportBundler,
  MonthlyUsage,
  noByoKey,
  NoSubscription,
  PlanSummary,
  SpendGovernance,
  Stripe,
  StripeFailed,
  StripePage,
  StripeWebhook,
  type WebhookOutcome,
  type WebhookRejected
} from "@tutor/billing"
import { CurrentPrincipal, type Principal, WebApp } from "@tutor/core"
import { SettingsStore } from "@tutor/core/capabilities/settings"
import { DiagramStore } from "@tutor/core/ports/DiagramStore"
import { StageStore } from "@tutor/core/ports/StageStore"
import { accountPorts } from "@tutor/learner-store/ports"
import { problem, WebAuthMiddleware } from "../auth/middleware.ts"
import { StepUpGuard, withStepUp } from "../auth/stepUp.ts"
import { LearnerAccounts } from "../background/deleteAccount.ts"
import { LearnerDiagrams } from "./diagramRoutes.ts"
import { Stages } from "./stageRoutes.ts"

const NO_STORE = { "cache-control": "no-store" }
/** Where Stripe sends the learner back to: the settings tab with the plan and their own key on it. */
const RETURN_PATH = "/settings?tab=key"
/** Far over any event Stripe sends. Anyone can post here, so no more than this is read before the signature says who. */
const MAX_WEBHOOK_SIZE = ByteSize.megabytes(1)

const send = <A>(schema: Schema.Codec<A, unknown>) => {
  const encode = HttpServerResponse.schemaJson(Schema.toCodecJson(schema))
  return (value: A) => Effect.orDie(encode(value, { headers: NO_STORE }))
}
const sendPlan = send(PlanSummary)
const sendUsage = send(MonthlyUsage)
const sendPage = send(StripePage)
const sendAttestation = send(AgeAttestation)

type Refusal = AlreadySubscribed | BillingUnavailable | NoSubscription | StripeFailed
const STATUS: Record<Refusal["_tag"], number> = {
  AlreadySubscribed: 409,
  NoSubscription: 409,
  StripeFailed: 502,
  BillingUnavailable: 503
}
/** A refusal in the learner's words. Stripe's own failing is logged with what it said, and only that. */
const refused = (error: Refusal) =>
  Effect.as(
    error._tag === "StripeFailed"
      ? Effect.logError("Stripe refused a call", {
          operation: error.operation,
          problem: error.problem,
          status: error.status
        })
      : Effect.void,
    problem(STATUS[error._tag], error._tag, error.message)
  )

const signedInRoutes = Effect.gen(function* () {
  const ages = yield* AgeGate
  const accounts = yield* LearnerAccounts
  const bundler = yield* ExportBundler
  const diagrams = yield* LearnerDiagrams
  const governance = yield* SpendGovernance
  const guard = yield* StepUpGuard
  const repo = yield* BillingRepo
  const stages = yield* Stages
  const stripe = yield* Stripe
  const site = yield* WebApp

  const portsOf = (principal: Principal) => accountPorts(accounts.object(principal), principal)
  /** The caller, and whether the tutor runs on their own key. Only whether: the key itself is never read here. */
  const caller = Effect.gen(function* () {
    const principal = yield* CurrentPrincipal
    const { configured } = yield* portsOf(principal).vault.keyStatus
    return { principal, learnerId: principal.learnerId, key: configured ? byoKey : noByoKey }
  })

  /** GET /api/billing/plan: the plan, its status and where the month's budget stands. */
  const plan = Effect.gen(function* () {
    const { key, learnerId } = yield* caller
    return yield* sendPlan(yield* governance.plan(learnerId, key))
  })

  /** GET /api/billing/usage: the month's tokens and cost, by what spent them. */
  const usage = Effect.gen(function* () {
    const { key, learnerId } = yield* caller
    return yield* sendUsage(yield* governance.usage(learnerId, key))
  })

  /** POST /api/billing/checkout: a page on Stripe's site to pay on. Never a second one while a plan is running. */
  const checkout = Effect.gen(function* () {
    const { learnerId } = yield* CurrentPrincipal
    const age = yield* ages.current(learnerId)
    if (Option.exists(age, ({ decision }) => decision._tag === "ParentalConsentRequired")) {
      return problem(403, "parental_consent_required", "A parent or guardian has to agree before a plan can be bought.")
    }
    const held = yield* repo.subscriptionOf(learnerId)
    if (Option.isSome(held) && held.value.status !== "canceled") {
      return yield* new AlreadySubscribed({ status: held.value.status })
    }
    const back = site.url(RETURN_PATH)
    const customerId = Option.map(held, (subscription) => subscription.customerId)
    return yield* sendPage(
      yield* stripe.createCheckoutSession({ learnerId, customerId, successUrl: back, cancelUrl: back })
    )
  }).pipe(Effect.catch(refused))

  /** POST /api/billing/portal: Stripe's own page for changing a card, reading invoices and cancelling. */
  const portal = Effect.gen(function* () {
    const { learnerId } = yield* CurrentPrincipal
    const held = yield* repo.subscriptionOf(learnerId)
    if (Option.isNone(held)) return yield* new NoSubscription({})
    const { customerId } = held.value
    return yield* sendPage(yield* stripe.createPortalSession({ customerId, returnUrl: site.url(RETURN_PATH) }))
  }).pipe(Effect.catch(refused))

  /** POST /api/account/age-gate: whether they may agree for themselves. What they typed is dropped once it's answered. */
  const ageGate = Effect.gen(function* () {
    const { learnerId } = yield* CurrentPrincipal
    const asked = yield* Effect.option(HttpServerRequest.schemaBodyJson(AgeQuestion))
    if (Option.isNone(asked)) {
      return problem(
        422,
        "invalid_birth_month",
        "Send a birth year, a month from 1 to 12 and a two-letter country code."
      )
    }
    return yield* sendAttestation(yield* ages.attest(learnerId, asked.value))
  })

  /** GET /api/account/export.json: everything we hold about them, as a file. Needs a sign-in from the last 10 minutes. */
  const exportAll = Effect.gen(function* () {
    const { key, learnerId, principal } = yield* caller
    const { text } = yield* bundler
      .export(learnerId, key)
      .pipe(
        Effect.provideService(StageStore, stages.of(principal)),
        Effect.provideService(DiagramStore, diagrams.of(principal)),
        Effect.provideService(SettingsStore, portsOf(principal).settings)
      )
    return HttpServerResponse.text(text, {
      contentType: "application/json",
      headers: {
        "cache-control": "private, no-store",
        "content-disposition": `attachment; filename="${EXPORT_FILENAME}"`,
        "x-content-type-options": "nosniff"
      }
    })
  }).pipe(withStepUp("manage"), Effect.provideService(StepUpGuard, guard))

  return Layer.mergeAll(
    HttpRouter.add("GET", "/api/billing/plan", plan),
    HttpRouter.add("GET", "/api/billing/usage", usage),
    HttpRouter.add("POST", "/api/billing/checkout", checkout),
    HttpRouter.add("POST", "/api/billing/portal", portal),
    HttpRouter.add("POST", "/api/account/age-gate", ageGate),
    HttpRouter.add("GET", "/api/account/export.json", exportAll)
  )
})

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
  HttpServerResponse.jsonUnsafe({ received: true, result }, { headers: NO_STORE })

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

/**
 * Billing, the age gate and the export under /api. Needs billing's services (`BillingLive` in `@tutor/billing`),
 * `StepUpGuard`, `LearnerAccounts`, `LearnerDiagrams`, `Stages`, `WebApp`, and what `WebAuthMiddleware` needs.
 */
export const BillingRoutes = Layer.merge(
  Layer.unwrap(signedInRoutes).pipe(Layer.provide(WebAuthMiddleware.layer)),
  Layer.unwrap(webhookRoute)
)
