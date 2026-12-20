/** What the Agents and Plan tabs read and change: grants to agents, the plan, and the way to pay in a browser. */
import { Effect, Layer, Schema } from "effect"
import { Command, Query } from "effect/ui"
import { AccountApi, type BillingPage, GrantInfo, PlanSummary } from "./accountApi.ts"
import { Browser, isWebAddress } from "./browser.ts"
import { Server } from "./config.ts"
import { ApiFailed, notThereYet } from "./http.ts"
import { GetAgents } from "./queries.ts"

const api = <A>(f: (api: AccountApi["Service"]) => A) => Effect.map(AccountApi, f)

/** Null from a server without the route, or with billing switched off, so the tab says so instead of failing. */
const orAbsent = <A>(call: Effect.Effect<A, ApiFailed>, absent: (status: number) => boolean) =>
  Effect.catchIf(
    call,
    ({ status }) => absent(status),
    () => Effect.succeed(null)
  )

/** The agents let in through a browser. Null from a server that doesn't list them yet. */
export class GetGrants extends Query.Service<GetGrants>()("tutor/tui/GetGrants", {
  success: Schema.NullOr(Schema.Array(GrantInfo)),
  error: ApiFailed,
  staleTime: "10 seconds"
}) {
  static readonly layer = this.toLayer(
    api(
      ({ grants }) =>
        () =>
          orAbsent(grants, notThereYet)
    )
  )
}

export class RevokeGrant extends Command.Service<RevokeGrant>()("tutor/tui/RevokeGrant", {
  args: { grantId: Schema.String },
  error: ApiFailed,
  mode: "queue",
  invalidates: () => [GetGrants, GetAgents]
}) {
  static readonly layer = this.toLayer(
    api(
      ({ revokeGrant }) =>
        ({ grantId }) =>
          revokeGrant(grantId)
    )
  )
}

/** The plan and this month's spend. Null where the server has no billing, or has it switched off. */
export class GetPlan extends Query.Service<GetPlan>()("tutor/tui/GetPlan", {
  success: Schema.NullOr(PlanSummary),
  error: ApiFailed,
  staleTime: "30 seconds"
}) {
  static readonly layer = this.toLayer(
    api(
      ({ plan }) =>
        () =>
          orAbsent(plan, (status) => notThereYet(status) || status === 503)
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
      const { billingPage } = yield* AccountApi
      const { origin } = yield* Server
      const browser = yield* Browser
      return ({ page }: { readonly page: BillingPage | "settings" }) =>
        Effect.gen(function* () {
          const made = page === "settings" ? "" : yield* Effect.orElseSucceed(billingPage(page), () => "")
          const url = isWebAddress(made) ? made : planSettingsOf(origin)
          return { url, opened: yield* browser.open(url) }
        })
    })
  )
}

export const AccountLive = Layer.mergeAll(GetGrants.layer, RevokeGrant.layer, GetPlan.layer, OpenBilling.layer)
