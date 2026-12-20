import { Context, Effect, Layer, Schema } from "effect"
import { HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http"
import { Agent } from "@tutor/domain"
import { Command } from "effect/ui"
import { ApiFailed, asApiFailed } from "./apiClient.ts"

/** Who the browser is signed in as, from /api/me. */
export const Me = Schema.Struct({ email: Schema.NullOr(Schema.String) })
export type Me = typeof Me.Type

/** The agents that can reach the learner's courses, the latest let in first, and the address to give another. */
export const Agents = Schema.Struct({ agents: Schema.Array(Agent), address: Schema.String })
export type Agents = typeof Agents.Type

/** Better Auth's own path, beside the API's: it ends the sign-in the cookie holds. */
export const SIGN_OUT_PATH = "/auth/sign-out"

/** The web app's I/O. It calls the API Worker's /api routes on the same origin. */
export class Account extends Context.Service<
  Account,
  {
    readonly me: Effect.Effect<Me, ApiFailed>
    readonly agents: Effect.Effect<Agents, ApiFailed>
    readonly signOut: Effect.Effect<void, ApiFailed>
  }
>()("@tutor/web/services/Account") {
  static readonly layerHttp = Layer.effect(
    Account,
    Effect.gen(function* () {
      const http = HttpClient.filterStatusOk(yield* HttpClient.HttpClient)
      const client = http.pipe(HttpClient.mapRequestInput(HttpClientRequest.prependUrl("/api")))
      return {
        me: client.get("/me").pipe(Effect.flatMap(HttpClientResponse.schemaBodyJson(Me)), asApiFailed),
        agents: client.get("/agents").pipe(Effect.flatMap(HttpClientResponse.schemaBodyJson(Agents)), asApiFailed),
        signOut: http
          .execute(HttpClientRequest.post(SIGN_OUT_PATH).pipe(HttpClientRequest.bodyJsonUnsafe({})))
          .pipe(Effect.asVoid, asApiFailed)
      }
    })
  )
}

/** Ends the sign-in. The app then loads afresh, signed out. */
export class SignOut extends Command.Service<SignOut>()("tutor/web/SignOut", { error: ApiFailed, mode: "switch" }) {
  static readonly layer = this.toLayer(Effect.map(Account, (account) => () => account.signOut)).pipe(
    Layer.provide(Account.layerHttp)
  )
}
