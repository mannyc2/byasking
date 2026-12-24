/** What the Agents and Plan tabs read and change: grants to agents, the plan, and the way to pay in a browser. */
import { Effect, Layer, Schema } from "effect"
import { Command, Query } from "effect/ui"
import { PlanSummary } from "@tutor/core/capabilities/billing"
import { ApiClient, ApiFailed, asApiFailed } from "@tutor/core/client"
import type { BillingPage } from "@tutor/client/plan"
import { Browser, isWebAddress } from "./browser.ts"
import { Server } from "./config.ts"

/** The plan and this month's spend. Null where the server has billing switched off, so the tab says so. */
export class GetPlan extends Query.Service<GetPlan>()("tutor/tui/GetPlan", {
  success: Schema.NullOr(PlanSummary),
  error: ApiFailed,
  staleTime: "30 seconds"
}) {
  static readonly layer = this.toLayer(
    Effect.map(
      ApiClient,
      (client) => () =>
        Effect.catchIf(
          asApiFailed(client.read.get_plan()),
          ({ status }) => status === 503,
          () => Effect.succeed(null)
        )
    )
  )
}

/** Where the website's own plan settings are. Stripe sends the learner back there too. */
export const planSettingsOf = (origin: string) => `${origin}/settings?tab=billing`

/**
 * Opens a payment page in the browser: Stripe's own when the server makes one, or else the website's plan settings,
 * where the learner's browser sign-in can. `settings` goes straight there. `opened` is false when no browser here
 * could show it, so the address is shown to copy instead.
 */
export class OpenBilling extends Command.Service<OpenBilling>()("tutor/tui/OpenBilling", {
  args: { page: Schema.Literals(["checkout", "portal", "settings"]) },
  success: Schema.Struct({ url: Schema.String, opened: Schema.Boolean }),
  mode: "switch"
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const { manage } = yield* ApiClient
      /** The address of a Stripe page made for this learner, which lasts a few minutes. Empty when none was made. */
      const stripe = (page: BillingPage) =>
        Effect.gen(function* () {
          const { url } = yield* page === "checkout" ? manage.start_checkout() : manage.open_billing_portal()
          return url
        }).pipe(Effect.orElseSucceed(() => ""))
      const { origin } = yield* Server
      const browser = yield* Browser
      return ({ page }) =>
        Effect.gen(function* () {
          const made = page === "settings" ? "" : yield* stripe(page)
          const url = isWebAddress(made) ? made : planSettingsOf(origin)
          return { url, opened: yield* browser.open(url) }
        })
    })
  )
}

export const AccountLive = Layer.mergeAll(GetPlan.layer, OpenBilling.layer)
