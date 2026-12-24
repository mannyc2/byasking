/** Where the page's turns with our own tutor run, and the Command that starts one. */
import type { TakeTurn } from "@tutor/core/capabilities/hosted"
import { hostedTurn, TurnLost } from "@tutor/client/hostedTurn"
import { ApiClient } from "@tutor/core/client"
import { AgentStreamEvent } from "@tutor/core/hosted/events"
import { CourseId, SessionHandle } from "@tutor/domain"
import { Context, Effect, Layer, Schema, type Stream } from "effect"
import { Command } from "effect/ui"

/** Where a turn runs. `layerHttp` is the real one. */
export class HostedTurns extends Context.Service<
  HostedTurns,
  {
    /** One turn. Whoever stops listening stops it, model call included: the request is aborted. */
    readonly turn: (request: TakeTurn) => Stream.Stream<AgentStreamEvent, TurnLost>
  }
>()("@tutor/web/session/agentStream/HostedTurns") {
  static readonly layerHttp = Layer.effect(
    HostedTurns,
    Effect.map(ApiClient, (client) => ({ turn: (request) => hostedTurn(client, request) }))
  ).pipe(Layer.provide(ApiClient.layer))
}

/** Says something to our tutor, and gives back its turn as it comes. A page has one at a time. */
export class RunTurn extends Command.Service<RunTurn>()("tutor/web/RunTurn", {
  args: { courseId: CourseId, sessionId: Schema.NullOr(SessionHandle), message: Schema.String },
  success: AgentStreamEvent,
  error: TurnLost,
  stream: true,
  mode: "switch"
}) {
  static readonly layer = this.toLayer(
    Effect.map(
      HostedTurns,
      (turns) =>
        ({ courseId, message, sessionId }) =>
          turns.turn({ courseId, message, ...(sessionId === null ? {} : { sessionId }) })
    )
  )
}
