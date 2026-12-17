import { Context, Effect, Layer, Schema, Stream } from "effect"
import { HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http"
import * as Socket from "effect/socket/Socket"
import { LiveChange, SessionView } from "@tutor/core/contracts"

export { SessionView }

/** The page lost the API: offline, the Worker restarting, or a sign-in that ran out. The feed retries. */
export class FeedLost extends Schema.TaggedError<FeedLost>()("FeedLost", { status: Schema.Number }) {}

/** Why an answer wasn't taken, in the words the API gave, for the learner to read. */
export class AnswerNotTaken extends Schema.TaggedError<AnswerNotTaken>()("AnswerNotTaken", { message: Schema.String }) {}

const Problem = Schema.Struct({ message: Schema.String })

export interface AnswerInput {
  readonly courseId: string
  readonly beatId: string
  readonly eventId: string
  readonly text: string | null
  readonly picked: ReadonlyArray<string>
}

/** The close code the learner's object sends for a course the learner isn't enrolled in. */
const CLOSE_UNKNOWN_COURSE = 4404

const decodeChange = Schema.decodeUnknownEffect(Schema.fromJsonString(LiveChange))

/** The session socket's address on the page's own origin. */
const liveUrl = (courseId: string) => {
  const { protocol, host } = globalThis.location
  return `${protocol === "https:" ? "wss" : "ws"}://${host}/api/live?course=${encodeURIComponent(courseId)}`
}

/** One live socket's views, until it drops. A drop fails with status 0, and an unknown course with 404. */
export const liveViews = (socket: Socket.Socket): Stream.Stream<SessionView, FeedLost> =>
  Stream.fromPull(Socket.readerString(socket)).pipe(
    Stream.mapEffect((text) => decodeChange(text)),
    Stream.map((change) => change.view),
    Stream.mapError((e) =>
      Socket.isSocketError(e) && e.reason._tag === "SocketCloseError" && e.reason.code === CLOSE_UNKNOWN_COURSE
        ? new FeedLost({ status: 404 })
        : new FeedLost({ status: 0 })
    ),
    // The server never ends the socket on purpose, so an end is a drop too.
    Stream.concat(Stream.fail(new FeedLost({ status: 0 }))),
    Stream.scoped
  )

/** The session page's I/O: the course's session view, its live changes, and the learner's answer. */
export class SessionFeed extends Context.Service<SessionFeed, {
  /** With `afterSeq`, the server holds the call until something changes past it, or about 20 seconds pass. */
  readonly view: (courseId: string, afterSeq: number | null) => Effect.Effect<SessionView, FeedLost>
  /**
   * The course's view each time the store moves, over the live socket (/api/live). The first view comes as the
   * socket opens. The stream fails when the socket drops; following it again is the caller's choice.
   */
  readonly changes: (courseId: string) => Stream.Stream<SessionView, FeedLost>
  readonly answer: (input: AnswerInput) => Effect.Effect<void, AnswerNotTaken>
}>()("tutor/web/SessionFeed") {
  static readonly layerHttp = Layer.effect(
    SessionFeed,
    Effect.gen(function*() {
      const client = (yield* HttpClient.HttpClient).pipe(HttpClient.mapRequestInput(HttpClientRequest.prependUrl("/api")))
      const path = (courseId: string) => `/session/${encodeURIComponent(courseId)}`
      const sockets = yield* Socket.WebSocketConstructor
      return {
        changes: (courseId) =>
          Stream.unwrap(
            Socket.makeWebSocket(liveUrl(courseId), { openTimeout: "10 seconds" }).pipe(
              Effect.map(liveViews),
              Effect.provideService(Socket.WebSocketConstructor, sockets)
            )
          ),
        view: (courseId, afterSeq) =>
          Effect.gen(function*() {
            const res = yield* client.get(path(courseId), { urlParams: afterSeq === null ? {} : { after: String(afterSeq) } })
            if (res.status !== 200) return yield* new FeedLost({ status: res.status })
            return yield* HttpClientResponse.schemaBodyJson(SessionView)(res)
          }).pipe(Effect.mapError((e) => (e instanceof FeedLost ? e : new FeedLost({ status: 0 })))),
        answer: ({ courseId, ...body }) =>
          Effect.gen(function*() {
            const res = yield* client.execute(
              HttpClientRequest.post(`${path(courseId)}/answer`).pipe(HttpClientRequest.bodyJsonUnsafe(body))
            )
            if (res.status === 200) return
            const { message } = yield* HttpClientResponse.schemaBodyJson(Problem)(res)
            return yield* new AnswerNotTaken({ message })
          }).pipe(
            Effect.mapError((e) =>
              e instanceof AnswerNotTaken ? e : new AnswerNotTaken({ message: "Your answer didn't reach the tutor. Try again." })
            )
          )
      }
    })
  )
}
