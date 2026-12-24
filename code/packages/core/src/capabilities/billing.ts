/**
 * What a learner sees and asks of billing: their plan, the month's budget, Stripe's pages and the age gate. Money is in
 * micro-cents, a millionth of a cent, so a single token's price is a whole number for nearly every model and no amount
 * is ever a float. apps/api implements these over `@tutor/billing`, which keeps the rest to itself.
 */
import { Schema } from "effect"
import { Count, Refusal } from "@tutor/domain"
import * as HttpApiSchema from "effect/http-api/HttpApiSchema"
import { defineContract, NoInput } from "@tutor/capability"
import { KeyVault } from "../ports/KeyVault.ts"
import { CurrentPrincipal } from "../principal.ts"
import { Instant } from "../views.ts"

export const PlanId = Schema.Literals(["free", "pro"])
export type PlanId = typeof PlanId.Type

export const SubscriptionStatus = Schema.Literals(["active", "trialing", "past_due", "canceled"])
export type SubscriptionStatus = typeof SubscriptionStatus.Type

export const MicroCents = Count.pipe(Schema.brand("MicroCents"))
export type MicroCents = typeof MicroCents.Type

/** A calendar month in UTC, as "2026-12". Budgets start over with each one. */
export const MonthKey = Schema.String.check(Schema.isPattern(/^\d{4}-(?:0[1-9]|1[0-2])$/u)).pipe(
  Schema.brand("MonthKey")
)
export type MonthKey = typeof MonthKey.Type

/** The month a budget covers, up to but not including `endsAt`. */
export const BillingPeriod = Schema.Struct({ monthKey: MonthKey, startsAt: Instant, endsAt: Instant })
export type BillingPeriod = typeof BillingPeriod.Type

/** Which of our model calls spent the tokens. */
export const SpendSource = Schema.Literals(["chat", "grader", "beat_writer", "narration", "course_draft"])
export type SpendSource = typeof SpendSource.Type

/** Who pays for a call to our model: the learner's own key, ours under their paid plan, or ours for their free lesson. */
export const Payer = Schema.Literals(["byo", "platform", "free"])
export type Payer = typeof Payer.Type

/** Where a learner stands against the month's budget for our model. */
export const SpendSnapshot = Schema.Struct({
  monthKey: MonthKey,
  usedMicroCents: MicroCents,
  /** 0 on a plan that pays for none of our model. */
  capMicroCents: MicroCents,
  /** Whole percent, rounded down, so 100 always means the budget is spent. It can pass 100 by the last call's cost. */
  percentUsed: Count,
  warningAt80: Schema.Boolean,
  exhausted: Schema.Boolean,
  /** The learner's own key runs the tutor, so none of this budget is touched. */
  byoActive: Schema.Boolean
})
export type SpendSnapshot = typeof SpendSnapshot.Type

/** A learner's plan, as their settings page shows it. It holds no Stripe id. */
export const PlanSummary = Schema.Struct({
  plan: PlanId,
  /** Null when they never subscribed. */
  status: Schema.NullOr(SubscriptionStatus),
  /** When the paid period ends or renews. Null until Stripe says. */
  currentPeriodEnd: Schema.NullOr(Instant),
  cancelAtPeriodEnd: Schema.Boolean,
  /** Whether Stripe's portal has anything to manage for them. */
  manageable: Schema.Boolean,
  /** Who would pay for a turn with the hosted tutor now. Null when nobody would, so a lesson page can say so first. */
  pays: Schema.NullOr(Payer),
  period: BillingPeriod,
  spend: SpendSnapshot
})
export type PlanSummary = typeof PlanSummary.Type

export const SourceUsage = Schema.Struct({
  source: SpendSource,
  calls: Count,
  inputTokens: Count,
  outputTokens: Count,
  microCents: MicroCents
})
export type SourceUsage = typeof SourceUsage.Type

/** A month's spend, by what spent it. Every source is listed, spent or not, in `SpendSource`'s order. */
export const MonthlyUsage = Schema.Struct({
  period: BillingPeriod,
  spend: SpendSnapshot,
  sources: Schema.Array(SourceUsage)
})
export type MonthlyUsage = typeof MonthlyUsage.Type

/** A page on Stripe's site to send the learner to. Anywhere else isn't Stripe's answer. */
export const StripePage = Schema.Struct({
  url: Schema.String.check(Schema.isPattern(/^https:\/\/(?:[a-z0-9-]+\.)*stripe\.com\//u))
})
export type StripePage = typeof StripePage.Type

/** An ISO 3166-1 alpha-2 code, or `EU` for someone in the Union whose member state isn't known. */
export const CountryCode = Schema.String.check(
  Schema.isPattern(/^[A-Z]{2}$/u, { message: "it isn't a two-letter country code such as US" })
)

/** What the age gate asks. A year and a month are enough, so no day is ever asked for. */
export const AgeQuestion = Schema.Struct({
  birthYear: Schema.Int.check(Schema.isBetween({ minimum: 1900, maximum: 2200 })),
  birthMonth: Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 12 })),
  countryCode: CountryCode
})
export type AgeQuestion = typeof AgeQuestion.Type

const held = { countryCode: CountryCode, consentAge: Schema.Int }
export const AgeDecision = Schema.TaggedUnion({
  /** Old enough to agree to their own account. */
  Allowed: held,
  /** A parent or guardian has to agree first. */
  ParentalConsentRequired: held
})
export type AgeDecision = typeof AgeDecision.Type

/** What is kept of an answer. */
export const AgeAttestation = Schema.Struct({ decision: AgeDecision, decidedAt: Instant })
export type AgeAttestation = typeof AgeAttestation.Type

/** This stage has no Stripe keys, so nothing here can be bought. */
export class BillingUnavailable extends Refusal<BillingUnavailable, { readonly brand: unique symbol }>()(
  "BillingUnavailable",
  {},
  () =>
    "Plans can't be bought here yet. Billing isn't set up on this server. Fix: use your own model key, or connect your own agent, which is free."
) {}

/** The portal manages a subscription, and the learner has none. */
export class NoSubscription extends Refusal<NoSubscription, { readonly brand: unique symbol }>()(
  "NoSubscription",
  {},
  () => "There is no subscription to manage. You're on the free plan. Fix: start the paid plan first."
) {}

/** The learner already pays, so a second checkout would charge them twice. */
export class AlreadySubscribed extends Refusal<AlreadySubscribed, { readonly brand: unique symbol }>()(
  "AlreadySubscribed",
  { status: SubscriptionStatus },
  () =>
    "You already have the paid plan. A second checkout would charge you twice. Fix: open Manage billing to change it."
) {}

/** Stripe didn't open the page. Why is in our logs, and none of it is the learner's to see. */
export class PaymentPageFailed extends Refusal<PaymentPageFailed, { readonly brand: unique symbol }>()(
  "PaymentPageFailed",
  { page: Schema.Literals(["checkout", "portal"]) },
  ({ page }) =>
    `The ${page} page didn't open. Our payment provider didn't answer as expected. Fix: try again in a moment; nothing was charged.`
) {}

/** Someone too young to agree for themselves can't buy a plan. */
export class ParentalConsentNeeded extends Refusal<ParentalConsentNeeded, { readonly brand: unique symbol }>()(
  "ParentalConsentNeeded",
  {},
  () => "A parent or guardian has to agree before a plan can be bought. Fix: ask one to buy it from their own account."
) {}

/** Billing's own failures, with the HTTP status each answers as. */
export const BillingDeclared = {
  AlreadySubscribed: AlreadySubscribed.pipe(HttpApiSchema.status(409)),
  NoSubscription: NoSubscription.pipe(HttpApiSchema.status(409)),
  ParentalConsentNeeded: ParentalConsentNeeded.pipe(HttpApiSchema.status(403)),
  PaymentPageFailed: PaymentPageFailed.pipe(HttpApiSchema.status(502)),
  BillingUnavailable: BillingUnavailable.pipe(HttpApiSchema.status(503))
} as const

export const getPlan = defineContract("get_plan", {
  description: "The learner's plan, its status and where the month's budget stands.",
  scope: "tutor:read",
  input: NoInput,
  output: PlanSummary,
  errors: [],
  annotations: { title: "Get the plan", readOnly: true, idempotent: true },
  dependencies: [CurrentPrincipal, KeyVault],
  http: { method: "GET", path: "/api/billing/plan" }
})

export const getUsage = defineContract("get_usage", {
  description: "The month's tokens and cost, by what spent them.",
  scope: "tutor:read",
  input: NoInput,
  output: MonthlyUsage,
  errors: [],
  annotations: { title: "Get the month's usage", readOnly: true, idempotent: true },
  dependencies: [CurrentPrincipal, KeyVault],
  http: { method: "GET", path: "/api/billing/usage" }
})

export const startCheckout = defineContract("start_checkout", {
  description: "A page on Stripe's site to buy the plan on. Never a second one while a plan is running.",
  scope: "tutor:manage",
  input: NoInput,
  output: StripePage,
  errors: [
    BillingDeclared.ParentalConsentNeeded,
    BillingDeclared.AlreadySubscribed,
    BillingDeclared.PaymentPageFailed,
    BillingDeclared.BillingUnavailable
  ],
  annotations: { title: "Buy the plan", readOnly: false, destructive: false, openWorld: true },
  dependencies: [CurrentPrincipal],
  http: { method: "POST", path: "/api/billing/checkout" }
})

export const openBillingPortal = defineContract("open_billing_portal", {
  description: "Stripe's own page for changing a card, reading invoices and cancelling.",
  scope: "tutor:manage",
  input: NoInput,
  output: StripePage,
  errors: [BillingDeclared.NoSubscription, BillingDeclared.PaymentPageFailed, BillingDeclared.BillingUnavailable],
  annotations: { title: "Manage billing", readOnly: false, destructive: false, openWorld: true },
  dependencies: [CurrentPrincipal],
  http: { method: "POST", path: "/api/billing/portal" }
})

export const attestAge = defineContract("attest_age", {
  description:
    "Whether the learner is old enough to agree for themselves where they live. What they typed is dropped once it's " +
    "answered: only the outcome is kept.",
  scope: "tutor:write",
  input: AgeQuestion,
  output: AgeAttestation,
  errors: [],
  annotations: { title: "Answer the age gate", readOnly: false, destructive: false, idempotent: true },
  dependencies: [CurrentPrincipal],
  http: { method: "POST", path: "/api/account/age-gate" }
})
