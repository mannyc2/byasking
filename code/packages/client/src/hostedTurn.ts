/**
 * One turn with our own tutor, for a learner with no agent of theirs connected: the learner's words go up, and the reply
 * comes back as Server-Sent Events, one for each thing the tutor says, does or shows. Whoever stops listening stops the
 * turn, model call included.
 */
import { MAX_MESSAGE, type TakeTurn } from "@tutor/core/capabilities/hosted"
import { ApiClient, asApiFailed } from "@tutor/core/client"
import { AgentStreamEvent } from "@tutor/core/hosted/events"
import type { Agent } from "@tutor/domain"
import { Effect, Option, Schema, Stream } from "effect"
import { Sse } from "effect/encoding"
import { HttpClientResponse } from "effect/http"

/** Whether our own tutor teaches the course, as it does when nobody else is. `web` is a session begun on the website. */
export const isHere = (agent: Agent | null): agent is "web" | "hosted" | null =>
  agent === null || agent === "web" || agent === "hosted"

/** Why these words can't be said to it, if they can't. */
export const whyNotSaid = (words: string): string | undefined =>
  words.length > MAX_MESSAGE ? `That's more than ${MAX_MESSAGE} characters. Shorten it, then send it again.` : undefined

/** The reply as the tutor calls a tool. What it says after one is a new sentence, and nothing in the stream spaces it. */
export const beforeTool = (reply: string) => (/\S$/u.test(reply) ? `${reply} ` : reply)

/** What the tutor is doing, for the tools that take a while. The rest go by without a word. */
export const toolWords = (name: string | null): string | undefined => {
  switch (name) {
    case "find_beats":
      return "Looking for a step that fits"
    case "search_corpus":
    case "get_passage":
      return "Reading the course's texts"
    case "guide_diagram":
    case "check_diagram":
    case "show_diagram":
    case "patch_diagram":
      return "Drawing"
    case "show_beat":
    case "update_stage":
      return "Setting the stage"
    case "record_answer":
      return "Looking at your answer"
    case "start_session":
      return "Starting the session"
    default:
      return undefined
  }
}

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
 * A response's bytes as the turn's events, up to the one that ends it. An event this app can't read is from a newer
 * server, and it's passed over. Bytes that end, break or go quiet before that fail with status 0.
 */
export const turnEvents = (bytes: Stream.Stream<Uint8Array, unknown>): Stream.Stream<AgentStreamEvent, TurnLost> =>
  bytes.pipe(
    Stream.decodeText(),
    // @effect-diagnostics-next-line unstableApiUsage:off -- Effect's event stream decoder is still marked unstable
    Stream.pipeThroughChannel(Sse.decode()),
    Stream.mapError(() => new TurnLost({ status: 0 })),
    Stream.timeoutOrElse({ duration: QUIET, orElse: () => brokeOff }),
    Stream.map(({ data }) => Option.toArray(decodeEvent(data))),
    Stream.flattenIterable,
    Stream.concat(brokeOff),
    Stream.takeUntil(isLast)
  )

/** Asks for the turn. The events are read here and not by the client, which would end the turn at one it didn't know. */
const open = (client: ApiClient["Service"], payload: TakeTurn) =>
  client.write.take_turn({ payload, responseMode: "response-only" }).pipe(
    Effect.flatMap(HttpClientResponse.filterStatusOk),
    asApiFailed,
    Effect.mapBoth({
      onSuccess: ({ stream }) => turnEvents(stream),
      onFailure: ({ status }) => new TurnLost({ status })
    })
  )

/** The turn's events, for an app that says itself what a lost one means. */
export const hostedTurn = (client: ApiClient["Service"], payload: TakeTurn) => Stream.unwrap(open(client, payload))

const failed = (error: string, message: string) => AgentStreamEvent.cases.Failed.make({ error, message })
const cutOff = failed("CutOff", "The tutor was cut off. Send your message again.")

/** The server wouldn't start the turn. Once one has started, the stream says why it stopped, such as a plan running out. */
const whyNot = (status: number) => {
  switch (status) {
    case 0:
      return failed("Unreachable", "The tutor didn't answer. Check your connection, then send it again.")
    case 401:
      return failed("SignedOut", "You're signed out. Sign in, then send it again.")
    default:
      return failed(`Status${status}`, "The tutor couldn't take that. Send it again in a moment.")
  }
}

/** The same turn for an app that shows what it hears: it always ends with `Done` or `Failed`, a lost one with a `Failed`. */
export const toldTurn = (payload: TakeTurn): Stream.Stream<AgentStreamEvent, never, ApiClient> =>
  ApiClient.pipe(
    Effect.flatMap((client) => open(client, payload)),
    Effect.match({
      onSuccess: Stream.catch(() => Stream.succeed(cutOff)),
      onFailure: ({ status }) => Stream.succeed(whyNot(status))
    }),
    Stream.unwrap
  )
