import { Layer } from "effect"
import { AgeGate } from "./ageGate.ts"
import { BillingRepo } from "./db/repo.ts"
import { ExportBundler } from "./exportBundle.ts"
import { SpendGovernance } from "./governance.ts"
import { Stripe } from "./stripe.ts"
import { StripeWebhook } from "./webhook.ts"

/**
 * Billing's services, over a `BillingDb`, a `StripeConfig`, an `HttpClient` and Effect's crypto. The paid plan's budget
 * is `ProBudget`'s default unless `proBudgetFromConfig` is provided as well, and nothing is free unless
 * `freeUseFromConfig` is.
 */
export const BillingLive = Layer.mergeAll(AgeGate.layer, ExportBundler.layer, Stripe.layer, StripeWebhook.layer).pipe(
  Layer.provideMerge(SpendGovernance.layer),
  Layer.provideMerge(BillingRepo.layer)
)
