/** What Plan and usage says: the plan and how it stands, this month's spend and what spent it, and where to manage it. */
import { timeWords } from "@tutor/design-system/options"
import type { DateTime } from "effect"
import { SITE_ORIGIN } from "../../routes.ts"
import type { MonthlyUsage, PlanSummary, SpendSource } from "../../services/billing.ts"

/** Billing is managed on the web, in its own Settings tab. */
export const BILLING_ADDRESS = `${SITE_ORIGIN}/settings?tab=billing`

export const NO_BILLING = "Your plan can't be read here yet. Plans and billing are in Settings on the web."

export const NOT_OPENED = "Safari couldn't open it. On any device, open tutor.byasking.com, then Settings."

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

/** When the paid period renews or ends. Nothing once it's cancelled, or before Stripe says. */
export const periodEnd = (
  { cancelAtPeriodEnd, currentPeriodEnd, status }: PlanSummary,
  now: DateTime.Zoned
): { readonly label: string; readonly value: string } | null => {
  if (currentPeriodEnd === null || status === null || status === "canceled") return null
  return {
    label: cancelAtPeriodEnd ? "Ends on" : "Renews on",
    value: timeWords({ at: currentPeriodEnd, now, form: "date" })
  }
}

/** What runs the tutor: the learner's own key, or the plan's budget. */
export const runsOn = ({ spend }: Pick<PlanSummary, "spend">): string =>
  spend.byoActive ? "Your own Anthropic key" : "This plan's budget"

/** The spend as a meter, when the plan's budget is what's spent, or else a sentence. */
export type Spend =
  | { readonly _tag: "Words"; readonly words: string }
  | { readonly _tag: "Budget"; readonly used: number; readonly cap: number; readonly words: string }

export const spendOf = ({ spend }: Pick<PlanSummary, "spend">): Spend => {
  if (spend.byoActive) return { _tag: "Words", words: "Your key runs the tutor, so none of the budget is used." }
  if (spend.capMicroCents === 0) {
    return {
      _tag: "Words",
      words: "This plan doesn't pay for the tutor's own model. Add your key in Tutor key, or change plan on the web."
    }
  }
  return {
    _tag: "Budget",
    used: Math.min(spend.usedMicroCents, spend.capMicroCents),
    cap: spend.capMicroCents,
    words: `${dollars(spend.usedMicroCents)} of ${dollars(spend.capMicroCents)} used`
  }
}

/** Only when the budget is nearly or wholly spent, and the learner's own key isn't in use. */
export const budgetWarning = ({ spend }: Pick<PlanSummary, "spend">): string | null => {
  if (spend.byoActive || spend.capMicroCents === 0) return null
  if (spend.exhausted) return "This month's budget is spent. The tutor waits until it starts over, or for your own key."
  return spend.warningAt80 ? `You've used ${spend.percentUsed}% of this month's budget.` : null
}

export const startsOver = ({ period }: Pick<PlanSummary, "period">, now: DateTime.Zoned): string =>
  `The budget starts over on ${timeWords({ at: period.endsAt, now, form: "date" })}.`

const sourceNames: Record<SpendSource, string> = {
  chat: "Conversation",
  grader: "Grading answers",
  beat_writer: "Writing lessons",
  narration: "Narration"
}

/** What spent the month's budget, each source that spent any. */
export const spentOn = ({ sources }: MonthlyUsage): ReadonlyArray<{ readonly label: string; readonly value: string }> =>
  sources
    .filter(({ microCents }) => microCents > 0)
    .map(({ microCents, source }) => ({ label: sourceNames[source], value: dollars(microCents) }))
