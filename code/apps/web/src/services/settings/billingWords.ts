/** What the plan and the month's spend come to in words. Nothing here draws, so the words are tested on their own. */
import type { PlanSummary, SourceUsage, SpendSnapshot, SpendSource } from "@tutor/core/capabilities/billing"
import { MICRO_CENTS_PER_CENT, WARN_PERCENT } from "./billingApi.ts"

/** The plans by what the page calls them. "Hosted Pro" pays for the tutor's model; Free runs on the learner's key. */
export const planName = (plan: PlanSummary["plan"]) => (plan === "pro" ? "Hosted Pro" : "Free")

/** A paid plan that's still running. A cancelled one is Free again, and can be bought once more. */
export const isPaying = ({ plan, status }: Pick<PlanSummary, "plan" | "status">) =>
  plan === "pro" && status !== null && status !== "canceled"

export const statusWords = ({ cancelAtPeriodEnd, pays, plan, status }: PlanSummary): string => {
  if (plan === "free" || status === null) {
    if (pays === "free") return "No subscription. Your first lesson here is free."
    return pays === "byo"
      ? "No subscription. The tutor runs on your own model key."
      : "No subscription. To be taught here, take a plan or add your own model key."
  }
  switch (status) {
    case "active":
      return cancelAtPeriodEnd ? "Active until the end of this period, then it stops." : "Active."
    case "trialing":
      return "On a trial."
    case "past_due":
      return "The last payment didn't go through. Update your card to keep the plan."
    case "canceled":
      return "Cancelled. The tutor runs on your own model key."
  }
}

/** What the end of the period means: a renewal, or the day it stops. */
export const periodEndWords = ({ cancelAtPeriodEnd }: Pick<PlanSummary, "cancelAtPeriodEnd">) =>
  cancelAtPeriodEnd ? "Ends on" : "Renews on"

/** An amount of money from micro-cents, in dollars to the cent: "$4.20". */
export const dollars = (microCents: number) => {
  const cents = Math.round(microCents / MICRO_CENTS_PER_CENT)
  return `$${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, "0")}`
}

/** Where the meter's fill stops, from 0 to 100: a budget past its cap still draws a full bar. */
export const filledPercent = ({ percentUsed }: Pick<SpendSnapshot, "percentUsed">) =>
  Math.min(100, Math.max(0, percentUsed))

/** What the meter says, for everyone and for screen readers alike. */
export const spendWords = (spend: SpendSnapshot) =>
  `${dollars(spend.usedMicroCents)} of ${dollars(spend.capMicroCents)} used, ${spend.percentUsed}%`

/** Where the budget stands, as one of the three things the page says about it. */
export type SpendStanding = "fine" | "warning" | "spent"
export const standingOf = ({ exhausted, warningAt80 }: Pick<SpendSnapshot, "exhausted" | "warningAt80">) =>
  exhausted ? "spent" : warningAt80 ? "warning" : "fine"

export const standingWords: Record<
  Exclude<SpendStanding, "fine">,
  { readonly text: string; readonly detail: string }
> = {
  warning: {
    text: `You've used ${WARN_PERCENT}% of this month's budget.`,
    detail: "The tutor keeps going until it's spent. Your own model key can take over from there."
  },
  spent: {
    text: "This month's budget is spent.",
    detail: "The hosted tutor waits for the new month. Your own model key runs it meanwhile."
  }
}

/** What each source of spend is, as the learner would say it. */
export const sourceNames: Record<SpendSource, string> = {
  chat: "Tutoring",
  grader: "Checking answers",
  beat_writer: "Writing beats",
  narration: "Reading aloud",
  course_draft: "Drafting courses"
}

/** Tokens in a count people read: "1,240". */
export const count = (n: number) => n.toLocaleString("en-US")

export const tokensOf = ({ inputTokens, outputTokens }: SourceUsage) => inputTokens + outputTokens
