/**
 * One turn with the tutor's own agent, for a learner with no agent of their
 * own connected. The server streams the turn as Server-Sent Events, and this
 * turns whatever can go wrong with that into the stream's own last event.
 */
import { Context, Effect, Layer, Option, Schema, Stream } from "effect"
import { Sse } from "effect/encoding"
import { HttpClient } from "effect/http"
import { DiagramBody } from "@tutor/diagram/types"
import { CourseId, SessionHandle } from "@tutor/domain"
import { Beat } from "@tutor/ui/session-stage/logic"
import { send } from "./http.ts"

/** What a turn streams, in order: words, tools and diagrams, at most one beat, then `Done` or `Failed`, and nothing after. */
export const TurnEvent = Schema.TaggedUnion({
  TextDelta: { text: Schema.String },
  ToolCall: { id: Schema.String, name: Schema.String },
  ToolResult: { id: Schema.String, name: Schema.String, ok: Schema.Boolean },
  BeatReady: { beat: Beat },
  /** A diagram the tutor showed, or the next version of one. */
  DiagramReady: { diagram: DiagramBody },
  Done: {},
  Failed: { error: Schema.String, message: Schema.String }
})
export type TurnEvent = typeof TurnEvent.Type

export const TurnRequest = Schema.Struct({
  courseId: CourseId,
  sessionId: Schema.NullOr(SessionHandle),
  message: Schema.String
})
export type TurnRequest = typeof TurnRequest.Type

/** The most one message holds. */
export const MOST_WORDS = 4000

const decodeEvent = Schema.decodeUnknownOption(Schema.fromJsonString(TurnEvent))
const Problem = Schema.Struct({ message: Schema.String })

const failed = (error: string, message: string) => TurnEvent.cases.Failed.make({ error, message })
const unreachable = failed("Unreachable", "The tutor didn't answer. Check your connection, then send it again.")
const cutOff = failed("CutOff", "The tutor was cut off. Send your message again.")

/** Why the server wouldn't start the turn. It says so itself where it can, such as when a plan has run out. */
const whyNot = (status: number, said: Option.Option<string>) => {
  if (status === 401) return failed("SignedOut", "You're signed out. Sign in, then send it again.")
  return failed(
    `Status${status}`,
    Option.getOrElse(said, () => "The tutor couldn't take that. Send it again in a moment.")
  )
}

const isLast = ({ _tag }: TurnEvent) => _tag === "Done" || _tag === "Failed"

export class HostedTutor extends Context.Service<
  HostedTutor,
  {
    /** Ends after `Done` or `Failed`, and always with one of them. Stopping it stops the turn. */
    readonly turn: (request: TurnRequest) => Stream.Stream<TurnEvent>
  }
>()("@tutor/tui/turn/HostedTutor") {
  static readonly layerHttp = Layer.effect(
    HostedTutor,
    Effect.map(HttpClient.HttpClient, (http) => ({
      turn: ({ courseId, message, sessionId }) => {
        const body = { courseId, message, ...(sessionId === null ? {} : { sessionId }) }
        const opened = http.execute(send("POST", "/api/agent/turn", body)).pipe(
          Effect.map((response): Stream.Stream<TurnEvent> => {
            if (response.status !== 200) {
              const said = Effect.option(Effect.flatMap(response.json, Schema.decodeUnknownEffect(Problem)))
              return Stream.fromEffect(
                Effect.map(said, (it) =>
                  whyNot(
                    response.status,
                    Option.map(it, ({ message: words }) => words)
                  )
                )
              )
            }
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
