/**
 * Our own tutor's turns, as the page hears them: `POST /api/agent/turn` answers with Server-Sent Events, one for each
 * thing the tutor says, does or shows. The browser can't import `@tutor/agent`, so the events are declared here as they
 * are on the wire, with the beat as the stage draws it.
 */
import { Context, Effect, Layer, Option, Schema, Stream } from "effect"
import * as Sse from "effect/encoding/Sse"
import { HttpClient, HttpClientRequest } from "effect/http"
import { Command } from "effect/ui"
import { DiagramBody } from "@tutor/diagram/types"
import { CourseId, DiagramId, DiagramRevision, SessionHandle } from "@tutor/domain"
import { Beat } from "@tutor/ui/session-stage/logic"
import { asApiFailed } from "../services/apiClient.ts"

const Count = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))

/** How near the month's budget for our model is to its end: 80% used, or all of it. */
export const SpendLevel = Schema.Literals(["warning", "exhausted"])
export type SpendLevel = typeof SpendLevel.Type

export const TurnEvent = Schema.TaggedUnion({
  /** More of what the tutor says. */
  TextDelta: { text: Schema.String },
  ToolCall: { id: Schema.String, name: Schema.String },
  ToolResult: { id: Schema.String, name: Schema.String, ok: Schema.Boolean },
  /** A picture of what it just said, which only this page gets. A beat it shows with `show_beat` comes over the socket. */
  BeatReady: { beat: Beat },
  DiagramReady: { diagramId: DiagramId, revision: DiagramRevision, diagram: DiagramBody },
  SpendNotice: { level: SpendLevel, percentUsed: Count, resetsAt: Schema.DateTimeUtcFromString },
  Done: { finishReason: Schema.String, inputTokens: Count, outputTokens: Count },
  /** The turn stopped and nothing of it was kept. `message` is for the learner. */
  Failed: { error: Schema.String, message: Schema.String }
})
export type TurnEvent = typeof TurnEvent.Type

/** The longest message a turn takes. */
export const MAX_MESSAGE = 4000

export const TurnRequest = Schema.Struct({
  courseId: CourseId,
  sessionId: Schema.optionalKey(SessionHandle),
  message: Schema.String
})
export type TurnRequest = typeof TurnRequest.Type

/** The turn never started, or broke off before it said how it ended. 0 is no answer, or one that stopped. */
export class TurnLost extends Schema.TaggedError<TurnLost, { readonly brand: unique symbol }>()("TurnLost", {
  status: Schema.Int
}) {}

/** Longer than the server lets any one call of the tutor's take. A stream that's quiet for this long is gone. */
const QUIET = "90 seconds"

const decodeEvent = Schema.decodeUnknownOption(Schema.fromJsonString(TurnEvent))
const isLast = ({ _tag }: TurnEvent) => _tag === "Done" || _tag === "Failed"
const brokeOff = Stream.fail(new TurnLost({ status: 0 }))

/**
 * A response's bytes as the turn's events, up to the one that ends it. An event this page can't read is from a newer
 * server, and it's passed over. Bytes that end, break or go quiet before that fail with status 0.
 */
export const turnEvents = (bytes: Stream.Stream<Uint8Array, unknown>): Stream.Stream<TurnEvent, TurnLost> =>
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
    readonly turn: (request: TurnRequest) => Stream.Stream<TurnEvent, TurnLost>
  }
>()("@tutor/web/session/agentStream/HostedTurns") {
  static readonly layerHttp = Layer.effect(
    HostedTurns,
    Effect.gen(function* () {
      const http = HttpClient.filterStatusOk(yield* HttpClient.HttpClient)
      return {
        turn: (request) =>
          HttpClientRequest.post("/api/agent/turn").pipe(
            HttpClientRequest.schemaBodyJson(TurnRequest)(request),
            Effect.flatMap(http.execute),
            asApiFailed,
            Effect.mapError(({ status }) => new TurnLost({ status })),
            Effect.map(({ stream }) => turnEvents(stream)),
            Stream.unwrap
          )
      }
    })
  )
}

/** Says something to our tutor, and gives back its turn as it comes. A page has one at a time. */
export class RunTurn extends Command.Service<RunTurn>()("tutor/web/RunTurn", {
  args: { courseId: CourseId, sessionId: Schema.NullOr(SessionHandle), message: Schema.String },
  success: TurnEvent,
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
