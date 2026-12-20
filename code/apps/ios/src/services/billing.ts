/**
 * The learner's plan and this month's spend: `GET /api/billing/plan` and `GET /api/billing/usage`. Billing's own
 * package is off limits to a client, so both are read here in the shape the server sends. A server without the routes,
 * or without billing set up, answers `null`: the section says so and sends the learner to the web.
 */
import { Effect, Layer, Schema } from "effect"
import { Query } from "effect/ui"
import { ApiFailed, get, jsonCall, onHttp } from "./api.ts"

const Count = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))

const Period = Schema.Struct({
  monthKey: Schema.String,
  startsAt: Schema.DateTimeUtcFromString,
  endsAt: Schema.DateTimeUtcFromString
})

/** Where this month's budget for the tutor's own model stands. Money is in micro-cents. */
const Spend = Schema.Struct({
  usedMicroCents: Count,
  /** 0 on a plan that pays for none of the tutor's model. */
  capMicroCents: Count,
  percentUsed: Count,
  warningAt80: Schema.Boolean,
  exhausted: Schema.Boolean,
  /** The learner's own key runs the tutor, so none of the budget is touched. */
  byoActive: Schema.Boolean
})

export const PlanSummary = Schema.Struct({
  plan: Schema.Literals(["free", "pro"]),
  /** Null when they never subscribed. */
  status: Schema.NullOr(Schema.Literals(["active", "trialing", "past_due", "canceled"])),
  currentPeriodEnd: Schema.NullOr(Schema.DateTimeUtcFromString),
  cancelAtPeriodEnd: Schema.Boolean,
  /** Whether there's a subscription to manage. */
  manageable: Schema.Boolean,
  period: Period,
  spend: Spend
})
export type PlanSummary = typeof PlanSummary.Type

export const SpendSource = Schema.Literals(["chat", "grader", "beat_writer", "narration"])
export type SpendSource = typeof SpendSource.Type

/** The month's spend by what spent it, every source listed, spent or not. */
export const MonthlyUsage = Schema.Struct({
  period: Period,
  spend: Spend,
  sources: Schema.Array(
    Schema.Struct({
      source: SpendSource,
      calls: Count,
      inputTokens: Count,
      outputTokens: Count,
      microCents: Count
    })
  )
})
export type MonthlyUsage = typeof MonthlyUsage.Type

/** Null where the server has no route yet (404, 501), or no billing set up (503). */
const orNone = <A, R>(read: Effect.Effect<A, ApiFailed, R>) =>
  Effect.catchIf(
    read,
    ({ status }) => status === 404 || status === 501 || status === 503,
    () => Effect.succeed(null)
  )

export class GetPlan extends Query.Service<GetPlan>()("tutor/ios/GetPlan", {
  success: Schema.NullOr(PlanSummary),
  error: ApiFailed,
  staleTime: "30 seconds"
}) {
  static readonly layer = this.toLayer(onHttp(() => orNone(jsonCall(PlanSummary, get("/api/billing/plan")))))
}

export class GetUsage extends Query.Service<GetUsage>()("tutor/ios/GetUsage", {
  success: Schema.NullOr(MonthlyUsage),
  error: ApiFailed,
  staleTime: "30 seconds"
}) {
  static readonly layer = this.toLayer(onHttp(() => orNone(jsonCall(MonthlyUsage, get("/api/billing/usage")))))
}

export const BillingLive = Layer.mergeAll(GetPlan.layer, GetUsage.layer)
