/**
 * The plan and the month's spend, over the typed client. Stripe's own pages do the paying: checkout and the portal each
 * answer with a page to go to, and the page leaves for it.
 */
import { apiCommand } from "@tutor/client/api"
import { GetPlan, GetUsage } from "@tutor/client/reads"
import { ApiClient } from "@tutor/core/client"
import { Layer } from "effect"

/** Money is in micro-cents, a millionth of a cent, as the server keeps it. */
export const MICRO_CENTS_PER_CENT = 1_000_000
/** The share of the budget, in percent, at which the learner is told. */
export const WARN_PERCENT = 80

/** Stripe's checkout for Hosted Pro: the page to pay on, which comes back to Settings once it's paid or put off. */
export class StartCheckout extends apiCommand<StartCheckout>()("manage", "start_checkout", { mode: "switch" }) {}

/** Stripe's portal, for the card, the invoices and cancelling. */
export class OpenPortal extends apiCommand<OpenPortal>()("manage", "open_billing_portal", { mode: "switch" }) {}

/** Every billing read and write, over the typed client. */
export const BillingLive = Layer.mergeAll(GetPlan.layer, GetUsage.layer, StartCheckout.layer, OpenPortal.layer).pipe(
  Layer.provideMerge(ApiClient.layer)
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
    case 503:
      return "Billing isn't open on this server yet. Nothing was charged."
    case 502:
      return "Stripe didn't answer. Nothing was charged. Try again in a minute."
    default:
      return doing === "checkout" ? "Checkout didn't open. Try again." : "The billing portal didn't open. Try again."
  }
}
