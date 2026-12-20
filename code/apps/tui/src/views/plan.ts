/** What the Plan tab says: the plan and how it stands, this month's spend, and what there is to press. */
import { timeWords } from "@tutor/design-system/options"
import type { DateTime } from "effect"
import type { BillingPage, PlanSummary } from "../accountApi.ts"

/** A micro-cent is a millionth of a cent. */
const MICRO_CENTS_PER_DOLLAR = 100_000_000

export const dollars = (microCents: number): string => `$${(microCents / MICRO_CENTS_PER_DOLLAR).toFixed(2)}`

export const planName = ({ plan }: Pick<PlanSummary, "plan">): string => (plan === "pro" ? "Pro" : "Free")

/** How the subscription stands. */
export const standing = ({ cancelAtPeriodEnd, status }: Pick<PlanSummary, "status" | "cancelAtPeriodEnd">) => {
  switch (status) {
    case null:
      return "No subscription"
    case "active":
      return cancelAtPeriodEnd ? "Ends when this period does" : "Active"
    case "trialing":
      return "On a free trial"
    case "past_due":
      return "The last payment didn't go through"
    case "canceled":
      return "Cancelled"
  }
}

/** When the paid period renews or ends, as a label and a date. Nothing once it's cancelled, or before Stripe says. */
export const periodEnd = (
  { cancelAtPeriodEnd, currentPeriodEnd, status }: PlanSummary,
  now: DateTime.Zoned
): { readonly label: string; readonly value: string } | null => {
  if (currentPeriodEnd === null || status === null || status === "canceled") return null
  const value = timeWords({ at: currentPeriodEnd, now, form: "date" })
  return { label: cancelAtPeriodEnd ? "Ends on" : "Renews on", value }
}

/** The spend in a sentence, or a meter's words when the plan has a budget to measure against. */
export type Spend =
  | { readonly _tag: "OwnKey"; readonly words: string }
  | { readonly _tag: "NoBudget"; readonly words: string }
  | { readonly _tag: "Budget"; readonly used: number; readonly cap: number; readonly words: string }

export const spendOf = ({ spend }: PlanSummary): Spend => {
  if (spend.byoActive) {
    return { _tag: "OwnKey", words: "Your own Anthropic key runs the tutor, so none of the budget is used." }
  }
  if (spend.capMicroCents === 0) {
    return {
      _tag: "NoBudget",
      words: "This plan doesn't pay for the tutor's own model. Add your key in Tutor key, or upgrade to Pro."
    }
  }
  return {
    _tag: "Budget",
    used: Math.min(spend.usedMicroCents, spend.capMicroCents),
    cap: spend.capMicroCents,
    words: `${dollars(spend.usedMicroCents)} of ${dollars(spend.capMicroCents)} used`
  }
}

/** A warning about the budget, only when it's nearly or wholly spent and the learner's own key isn't in use. */
export const budgetWarning = ({ spend }: PlanSummary): string | null => {
  if (spend.byoActive || spend.capMicroCents === 0) return null
  if (spend.exhausted) return "This month's budget is spent. The tutor waits until it starts over, or for your own key."
  return spend.warningAt80 ? `You've used ${spend.percentUsed}% of this month's budget.` : null
}

export const startsOver = ({ period }: PlanSummary, now: DateTime.Zoned): string =>
  `The budget starts over on ${timeWords({ at: period.endsAt, now, form: "date" })}.`

/** What there is to do: manage the subscription there is, or upgrade from Free. Nothing on a Pro plan without one. */
export const billingAction = ({
  manageable,
  plan
}: PlanSummary): { readonly label: string; readonly page: BillingPage } | null => {
  if (manageable) return { label: "Manage billing", page: "portal" }
  return plan === "free" ? { label: "Upgrade to Pro", page: "checkout" } : null
}

export const NO_BILLING =
  "Plans and billing aren't available from this server yet. Your plan is in the website's settings."

export const OPENED = "It's open in your browser. Come back here once you're done."

export const NO_BROWSER = "No browser here could open it. Open this address on a device you're signed in on."
