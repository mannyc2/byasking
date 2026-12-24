/**
 * Our own tutor's turns, as the page hears them: `take_turn` answers with Server-Sent Events, one for each thing the
 * tutor says, does or shows.
 */
import { TakeTurn } from "@tutor/core/capabilities/hosted"
import { ApiClient, asApiFailed } from "@tutor/core/client"
import { AgentStreamEvent } from "@tutor/core/hosted/events"
import { CourseId, SessionHandle } from "@tutor/domain"
import { Context, Effect, Layer, Option, Schema, Stream } from "effect"
import * as Sse from "effect/encoding/Sse"
import { HttpClientResponse } from "effect/http"
import { Command } from "effect/ui"

/** The turn never started, or broke off before it said how it ended. 0 is no answer, or one that stopped. */
export class TurnLost extends Schema.TaggedError<TurnLost, { readonly brand: unique symbol }>()("TurnLost", {
  status: Schema.Int
}) {}

/** Longer than the server lets any one call of the tutor's take. A stream that's quiet for this long is gone. */
const QUIET = "90 seconds"

const decodeEvent = Schema.decodeUnknownOption(Schema.fromJsonString(AgentStreamEvent))
const isLast = ({ _tag }: AgentStreamEvent) => _tag === "Done" || _tag === "Failed"
const brokeOff = Stream.fail(new TurnLost({ status: 0 }))

/**
 * A response's bytes as the turn's events, up to the one that ends it. An event this page can't read is from a newer
 * server, and it's passed over. Bytes that end, break or go quiet before that fail with status 0.
 */
export const turnEvents = (bytes: Stream.Stream<Uint8Array, unknown>): Stream.Stream<AgentStreamEvent, TurnLost> =>
  bytes.pipe(
    Stream.decodeText(),
    // @effect-diagnostics-next-line unstableApiUsage:off
    Stream.pipeThroughChannel(Sse.decode()),
    Stream.mapError(() => new TurnLost({ status: 0 })),
    Stream.timeoutOrElse({ duration: QUIET, orElse: () => brokeOff }),
    Stream.map(({ data }) => Option.toArray(decodeEvent(data))),
    Stream.flattenIterable,
    Stream.concat(brokeOff),
    Stream.takeUntil(isLast)
  )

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
    Effect.map(ApiClient, (client) => ({
      turn: (payload) =>
        // The events are read here and not by the client, which would end the turn at one it didn't know.
        client.write.take_turn({ payload, responseMode: "response-only" }).pipe(
          Effect.flatMap(HttpClientResponse.filterStatusOk),
          asApiFailed,
          Effect.mapError(({ status }) => new TurnLost({ status })),
          Effect.map(({ stream }) => turnEvents(stream)),
          Stream.unwrap
        )
    }))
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
