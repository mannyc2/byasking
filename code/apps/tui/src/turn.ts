/**
 * One turn with the tutor's own agent, for a learner with no agent of their
 * own connected. The server streams the turn as Server-Sent Events, and this
 * turns whatever can go wrong with that into the stream's own last event.
 */
import { TakeTurn } from "@tutor/core/capabilities/hosted"
import { ApiClient } from "@tutor/core/client"
import { AgentStreamEvent } from "@tutor/core/hosted/events"
import { Context, Effect, Layer, Option, Schema, Stream } from "effect"
import { Sse } from "effect/encoding"

const decodeEvent = Schema.decodeUnknownOption(Schema.fromJsonString(AgentStreamEvent))

const failed = (error: string, message: string) => AgentStreamEvent.cases.Failed.make({ error, message })
const unreachable = failed("Unreachable", "The tutor didn't answer. Check your connection, then send it again.")
const cutOff = failed("CutOff", "The tutor was cut off. Send your message again.")

/** The server wouldn't start the turn. Once one has started, the stream says why it stopped, such as a plan running out. */
const whyNot = (status: number) =>
  status === 401
    ? failed("SignedOut", "You're signed out. Sign in, then send it again.")
    : failed(`Status${status}`, "The tutor couldn't take that. Send it again in a moment.")

const isLast = ({ _tag }: AgentStreamEvent) => _tag === "Done" || _tag === "Failed"

export class HostedTutor extends Context.Service<
  HostedTutor,
  {
    /** Ends after `Done` or `Failed`, and always with one of them. Stopping it stops the turn. */
    readonly turn: (request: TakeTurn) => Stream.Stream<AgentStreamEvent>
  }
>()("@tutor/tui/turn/HostedTutor") {
  static readonly layer = Layer.effect(
    HostedTutor,
    Effect.map(ApiClient, (client) => ({
      turn: (payload) => {
        // The events are read here and not by the client, which would end the turn at one it didn't know.
        const opened = client.write.take_turn({ payload, responseMode: "response-only" }).pipe(
          Effect.map((response): Stream.Stream<AgentStreamEvent> => {
            if (response.status !== 200) return Stream.succeed(whyNot(response.status))
            return response.stream.pipe(
              Stream.decodeText,
              // @effect-diagnostics-next-line unstableApiUsage:off -- Effect's event stream decoder is still marked unstable
              Stream.pipeThroughChannel(Sse.decode()),
              // An event it can't read is from a newer server, and the rest of the turn still counts.
              Stream.flatMap(({ data }) =>
                Option.match(decodeEvent(data), {
                  onNone: () => Stream.empty,
                  onSome: (event) => Stream.succeed(event)
                })
              ),
              Stream.catch(() => Stream.succeed(cutOff)),
              Stream.concat(Stream.succeed(cutOff))
            )
          }),
          Effect.orElseSucceed(() => Stream.succeed(unreachable))
        )
        return Stream.unwrap(opened).pipe(Stream.takeUntil(isLast))
      }
    }))
  )
}
