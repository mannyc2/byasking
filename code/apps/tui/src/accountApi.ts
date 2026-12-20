/**
 * Who else can reach the learner's courses, and what their plan has spent: the grant and billing routes. Billing's own
 * package is off limits to a client, so its plan is read here from the shape the server sends.
 */
import { Agent } from "@tutor/domain"
import { Context, Effect, Layer, Schema } from "effect"
import { HttpClient } from "effect/http"
import type { ApiFailed } from "./http.ts"
import { get, id, jsonCall, send, voidCall } from "./http.ts"

/** An agent the learner let in through a browser, such as Claude on the web. */
export const GrantInfo = Schema.Struct({
  grantId: Schema.String,
  agent: Agent,
  host: Schema.String,
  scopes: Schema.Array(Schema.String),
  lastUsedAt: Schema.NullOr(Schema.DateTimeUtcFromString)
})
export type GrantInfo = typeof GrantInfo.Type

const Count = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))

/** The learner's plan, and where this month's budget for the tutor's own model stands. Money is in micro-cents. */
export const PlanSummary = Schema.Struct({
  plan: Schema.Literals(["free", "pro"]),
  /** Null when they never subscribed. */
  status: Schema.NullOr(Schema.Literals(["active", "trialing", "past_due", "canceled"])),
  currentPeriodEnd: Schema.NullOr(Schema.DateTimeUtcFromString),
  cancelAtPeriodEnd: Schema.Boolean,
  /** Whether there's a subscription to manage. */
  manageable: Schema.Boolean,
  period: Schema.Struct({
    monthKey: Schema.String,
    startsAt: Schema.DateTimeUtcFromString,
    endsAt: Schema.DateTimeUtcFromString
  }),
  spend: Schema.Struct({
    usedMicroCents: Count,
    /** 0 on a plan that pays for none of the tutor's model. */
    capMicroCents: Count,
    percentUsed: Count,
    warningAt80: Schema.Boolean,
    exhausted: Schema.Boolean,
    /** The learner's own key runs the tutor, so none of the budget is touched. */
    byoActive: Schema.Boolean
  })
})
export type PlanSummary = typeof PlanSummary.Type

/** Where the server sends the learner to pay: a new subscription, or the one they have. */
export type BillingPage = "checkout" | "portal"

const Grants = Schema.Struct({ grants: Schema.Array(GrantInfo) })
const Page = Schema.Struct({ url: Schema.String })

type Call<A> = Effect.Effect<A, ApiFailed>

export class AccountApi extends Context.Service<
  AccountApi,
  {
    readonly grants: Call<ReadonlyArray<GrantInfo>>
    readonly revokeGrant: (grantId: string) => Call<void>
    readonly plan: Call<PlanSummary>
    /** The address of a payment page made for this learner, which lasts a few minutes. */
    readonly billingPage: (page: BillingPage) => Call<string>
  }
>()("@tutor/tui/accountApi") {
  static readonly layerHttp = Layer.effect(
    AccountApi,
    Effect.map(HttpClient.HttpClient, (http) => {
      const on = <A>(effect: Effect.Effect<A, ApiFailed, HttpClient.HttpClient>) =>
        Effect.provideService(effect, HttpClient.HttpClient, http)
      return {
        grants: on(Effect.map(jsonCall(Grants, get("/api/grants")), ({ grants }) => grants)),
        revokeGrant: (grantId) => on(voidCall(send("DELETE", `/api/grants/${id(grantId)}`))),
        plan: on(jsonCall(PlanSummary, get("/api/billing/plan"))),
        billingPage: (page) =>
          on(Effect.map(jsonCall(Page, send("POST", `/api/billing/${page}`, {})), ({ url }) => url))
      }
    })
  )
}
