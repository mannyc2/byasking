import { Context, Effect, Layer, Schema } from "effect"
import { HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http"
import { Agent } from "@tutor/domain"
import { type ApiFailed, asApiFailed } from "./apiClient.ts"

/** Who the browser is signed in as, from /api/me. */
export const Me = Schema.Struct({ email: Schema.NullOr(Schema.String) })
export type Me = typeof Me.Type

/** The agents that can reach the learner's courses, the latest let in first, and the address to give another. */
export const Agents = Schema.Struct({ agents: Schema.Array(Agent), address: Schema.String })
export type Agents = typeof Agents.Type

/** The web app's I/O. It calls the API Worker's /api routes on the same origin. */
export class Account extends Context.Service<
  Account,
  {
    readonly me: Effect.Effect<Me, ApiFailed>
    readonly agents: Effect.Effect<Agents, ApiFailed>
  }
>()("@tutor/web/services/Account") {
  static readonly layerHttp = Layer.effect(
    Account,
    Effect.gen(function* () {
      const client = HttpClient.filterStatusOk(
        (yield* HttpClient.HttpClient).pipe(HttpClient.mapRequestInput(HttpClientRequest.prependUrl("/api")))
      )
      return {
        me: client.get("/me").pipe(Effect.flatMap(HttpClientResponse.schemaBodyJson(Me)), asApiFailed),
        agents: client.get("/agents").pipe(Effect.flatMap(HttpClientResponse.schemaBodyJson(Agents)), asApiFailed)
      }
    })
  )
}
