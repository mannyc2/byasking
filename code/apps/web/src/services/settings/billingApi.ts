/**
 * The billing routes, as the page reads them. `@tutor/billing` is the server's and stays out of the browser, so its
 * shapes are written again here, and only the fields the page shows. Stripe's own pages do the paying: checkout and the
 * portal each answer with a page to go to, and the page leaves for it.
 */
import { Context, Effect, Layer, Schema } from "effect"
import { HttpClient } from "effect/http"
import { Command, Query } from "effect/ui"
import { ApiFailed } from "../apiClient.ts"
import { get, jsonCall, send } from "../http.ts"

/** Money is in micro-cents, a millionth of a cent, as the server keeps it. */
export const MICRO_CENTS_PER_CENT = 1_000_000
/** The share of the budget, in percent, at which the learner is told. */
export const WARN_PERCENT = 80

const Count = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))

export const PlanId = Schema.Literals(["free", "pro"])
export type PlanId = typeof PlanId.Type

export const SubscriptionStatus = Schema.Literals(["active", "trialing", "past_due", "canceled"])
export type SubscriptionStatus = typeof SubscriptionStatus.Type

/** What spent the tokens: the tutor talking, grading, writing beats and reading aloud. */
export const SpendSource = Schema.Literals(["chat", "grader", "beat_writer", "narration"])
export type SpendSource = typeof SpendSource.Type

/** The month a budget covers, up to but not including `endsAt`. */
export const BillingPeriod = Schema.Struct({
  monthKey: Schema.String,
  startsAt: Schema.DateTimeUtcFromString,
  endsAt: Schema.DateTimeUtcFromString
})

/** Where the month's budget stands. A cap of 0 is a plan that pays for none of our model. */
export const SpendSnapshot = Schema.Struct({
  monthKey: Schema.String,
  usedMicroCents: Count,
  capMicroCents: Count,
  /** Whole percent, rounded down. It can pass 100 by the last call's cost. */
  percentUsed: Count,
  warningAt80: Schema.Boolean,
  exhausted: Schema.Boolean,
  /** The learner's own key runs the tutor, so none of the budget is touched. */
  byoActive: Schema.Boolean
})
export type SpendSnapshot = typeof SpendSnapshot.Type

export const PlanSummary = Schema.Struct({
  plan: PlanId,
  /** Null when they never subscribed. */
  status: Schema.NullOr(SubscriptionStatus),
  currentPeriodEnd: Schema.NullOr(Schema.DateTimeUtcFromString),
  cancelAtPeriodEnd: Schema.Boolean,
  /** Whether Stripe's portal has anything to manage for them. */
  manageable: Schema.Boolean,
  period: BillingPeriod,
  spend: SpendSnapshot
})
export type PlanSummary = typeof PlanSummary.Type

export const SourceUsage = Schema.Struct({
  source: SpendSource,
  calls: Count,
  inputTokens: Count,
  outputTokens: Count,
  microCents: Count
})
export type SourceUsage = typeof SourceUsage.Type

/** A month's spend, by what spent it. Every source is listed, spent or not. */
export const MonthlyUsage = Schema.Struct({
  period: BillingPeriod,
  spend: SpendSnapshot,
  sources: Schema.Array(SourceUsage)
})
export type MonthlyUsage = typeof MonthlyUsage.Type

/** A page on Stripe's site, for paying or for managing what's paid. */
const StripePage = Schema.Struct({ url: Schema.String })

type Call<A> = Effect.Effect<A, ApiFailed>

export class BillingApi extends Context.Service<
  BillingApi,
  {
    readonly plan: Call<PlanSummary>
    readonly usage: Call<MonthlyUsage>
    readonly checkout: Call<typeof StripePage.Type>
    readonly portal: Call<typeof StripePage.Type>
  }
>()("@tutor/web/services/settings/billingApi") {
  static readonly layerHttp = Layer.effect(
    BillingApi,
    Effect.map(HttpClient.HttpClient, (http) => {
      const on = <A>(effect: Effect.Effect<A, ApiFailed, HttpClient.HttpClient>) =>
        Effect.provideService(effect, HttpClient.HttpClient, http)
      return {
        plan: on(jsonCall(PlanSummary, get("/api/billing/plan"))),
        usage: on(jsonCall(MonthlyUsage, get("/api/billing/usage"))),
        checkout: on(jsonCall(StripePage, send("POST", "/api/billing/checkout", {}))),
        portal: on(jsonCall(StripePage, send("POST", "/api/billing/portal", {})))
      }
    })
  )
}

export class GetPlan extends Query.Service<GetPlan>()("tutor/web/GetPlan", {
  success: PlanSummary,
  error: ApiFailed,
  staleTime: "30 seconds"
}) {
  static readonly layer = this.toLayer(Effect.map(BillingApi, (api) => () => api.plan))
}

export class GetUsage extends Query.Service<GetUsage>()("tutor/web/GetUsage", {
  success: MonthlyUsage,
  error: ApiFailed,
  staleTime: "30 seconds"
}) {
  static readonly layer = this.toLayer(Effect.map(BillingApi, (api) => () => api.usage))
}

/** Stripe's checkout for Hosted Pro: the page to pay on, which comes back to Settings once it's paid or put off. */
export class StartCheckout extends Command.Service<StartCheckout>()("tutor/web/StartCheckout", {
  success: StripePage,
  error: ApiFailed,
  mode: "switch"
}) {
  static readonly layer = this.toLayer(Effect.map(BillingApi, (api) => () => api.checkout))
}

/** Stripe's portal, for the card, the invoices and cancelling. */
export class OpenPortal extends Command.Service<OpenPortal>()("tutor/web/OpenPortal", {
  success: StripePage,
  error: ApiFailed,
  mode: "switch"
}) {
  static readonly layer = this.toLayer(Effect.map(BillingApi, (api) => () => api.portal))
}

/** Every billing read and write, over the app's HttpClient. */
export const BillingLive = Layer.mergeAll(GetPlan.layer, GetUsage.layer, StartCheckout.layer, OpenPortal.layer).pipe(
  Layer.provideMerge(BillingApi.layerHttp)
)

/** Why checkout or the portal didn't open, in the learner's words. */
export const refusedWords = (status: number, doing: "checkout" | "portal") => {
  switch (status) {
    case 403:
      return "A parent or guardian has to agree before a plan can be bought."
    case 409:
      return doing === "checkout"
        ? "A plan is already running on this account. Manage it instead."
        : "There's no subscription to manage yet."
    case 404:
    case 501:
    case 503:
      return "Billing isn't open on this server yet. Nothing was charged."
    case 502:
      return "Stripe didn't answer. Nothing was charged. Try again in a minute."
    default:
      return doing === "checkout" ? "Checkout didn't open. Try again." : "The billing portal didn't open. Try again."
  }
}
