/**
 * One turn with the hosted tutor: the learner's words go to
 * `POST /api/agent/turn`, and its reply comes back as Server-Sent Events, a
 * piece at a time: words, the tools it used, at most one beat for the stage,
 * then `Done` or `Failed`. The beat reaches the stage through the live socket
 * like any other, so the turn only needs to say it's there.
 */
import { CourseId, SessionHandle } from "@tutor/domain"
import { Cause, Effect, Option, Schema, Stream } from "effect"
import { HttpClient, HttpClientRequest } from "effect/http"
import { ApiFailed, asApiFailed } from "./api.ts"

export const TURN_PATH = "/api/agent/turn"

/** What one turn streams, as the app reads it. A beat's content comes by the stage, so it isn't read here. */
export const TurnEvent = Schema.TaggedUnion({
  /** More of the tutor's reply. */
  TextDelta: { text: Schema.String },
  /** The tutor called a tool. What it sent stays on the server. */
  ToolCall: { id: Schema.String, name: Schema.String },
  ToolResult: { id: Schema.String, name: Schema.String, ok: Schema.Boolean },
  /** The stage has a beat for what the tutor just said. */
  BeatReady: {},
  /** The turn is over and kept. */
  Done: {},
  /** The turn stopped and wasn't kept. `message` is for the learner. */
  Failed: { error: Schema.String, message: Schema.String }
})
export type TurnEvent = typeof TurnEvent.Type

/** What the learner sends: the course, its open session if any, and what they wrote. */
export const TurnRequest = Schema.Struct({
  courseId: CourseId,
  sessionId: Schema.optionalKey(SessionHandle),
  message: Schema.String
})
export type TurnRequest = typeof TurnRequest.Type

/** The most a turn's message holds. */
export const MOST_TURN_CHARACTERS = 4000

const decodeEvent = Schema.decodeUnknownOption(Schema.fromJsonString(TurnEvent))

/**
 * One `data:` line as an event. The API writes each event's JSON on a single
 * line, with its tag in it, so the `event:` lines add nothing. An event it
 * can't read is news from a newer server: left out.
 */
const eventOf = (line: string): Option.Option<TurnEvent> =>
  line.startsWith("data:") ? decodeEvent(line.slice("data:".length).trim()) : Option.none()

/** How a turn that couldn't be had ends, for the learner. */
export const turnFailed = (status: number): TurnEvent =>
  TurnEvent.cases.Failed.make({
    error: status === 0 ? "Offline" : "TurnRefused",
    message:
      status === 0
        ? "The tutor couldn't be reached. Check your connection, then send it again."
        : status === 402
          ? "Your hosted tutor time has run out. Add your own key in Settings to go on."
          : "The tutor didn't take that turn. Send it again in a moment."
  })

/**
 * The turn's events, ending with `Done` or `Failed`. A turn that can't start,
 * or a stream that breaks, ends with a `Failed` of its own, so the screen
 * always hears how it ended.
 */
export const hostedTurn = (turn: TurnRequest): Stream.Stream<TurnEvent, never, HttpClient.HttpClient> =>
  Stream.unwrap(
    Effect.gen(function* () {
      const http = HttpClient.filterStatusOk(yield* HttpClient.HttpClient)
      const request = HttpClientRequest.post(TURN_PATH).pipe(
        HttpClientRequest.setHeader("accept", "text/event-stream"),
        HttpClientRequest.bodyJsonUnsafe(turn)
      )
      const response = yield* asApiFailed(http.execute(request))
      return response.stream.pipe(
        Stream.decodeText,
        Stream.splitLines,
        Stream.map(eventOf),
        Stream.filter(Option.isSome),
        Stream.map((event) => event.value),
        Stream.takeUntil((event) => event._tag === "Done" || event._tag === "Failed")
      )
    })
  ).pipe(
    Stream.catchCause((cause) => {
      if (Cause.hasInterruptsOnly(cause)) return Stream.fromEffect(Effect.interrupt)
      const error = Cause.squash(cause)
      return Stream.succeed(turnFailed(error instanceof ApiFailed ? error.status : 0))
    })
  )
