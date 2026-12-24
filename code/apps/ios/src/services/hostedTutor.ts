/**
 * One turn with the hosted tutor: the learner's words go up, and its reply
 * comes back as Server-Sent Events, a piece at a time: words, the tools it
 * used, at most one beat for the stage, then `Done` or `Failed`. The beat
 * reaches the stage through the live socket like any other, so the turn only
 * needs to say it's there.
 */
import type { TakeTurn } from "@tutor/core/capabilities/hosted"
import { ApiClient } from "@tutor/core/client"
import { AgentStreamEvent } from "@tutor/core/hosted/events"
import { Effect, Option, Schema, Stream } from "effect"
import { Sse } from "effect/encoding"

const decodeEvent = Schema.decodeUnknownOption(Schema.fromJsonString(AgentStreamEvent))

const failed = (error: string, message: string) => AgentStreamEvent.cases.Failed.make({ error, message })
const unreachable = failed("Unreachable", "The tutor couldn't be reached. Check your connection, then send it again.")
const cutOff = failed("CutOff", "The tutor was cut off. Send it again.")
/** The server wouldn't start the turn. Once one has started, the stream says why it stopped, such as a plan running out. */
const refused = failed("Refused", "The tutor didn't take that turn. Send it again in a moment.")

const isLast = ({ _tag }: AgentStreamEvent) => _tag === "Done" || _tag === "Failed"

/**
 * The turn's events, ending with `Done` or `Failed`. A turn that can't start,
 * or a stream that breaks, ends with a `Failed` of its own, so the screen
 * always hears how it ended.
 */
export const hostedTurn = (payload: TakeTurn): Stream.Stream<AgentStreamEvent, never, ApiClient> =>
  Stream.unwrap(
    // The events are read here and not by the client, which would end the turn at one it didn't know.
    ApiClient.use((client) => client.write.take_turn({ payload, responseMode: "response-only" })).pipe(
      Effect.map((response): Stream.Stream<AgentStreamEvent> => {
        if (response.status !== 200) return Stream.succeed(refused)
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
  ).pipe(Stream.takeUntil(isLast))
