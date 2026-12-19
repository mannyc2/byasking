import { Context, Effect, Layer, Schema, Stream } from "effect"
import * as Socket from "effect/socket/Socket"
import type { CourseId } from "@tutor/domain"
import { ApiClient, ApiFailed, asApiFailed } from "../services/apiClient.ts"
import { type CourseView, LiveChange, type SessionStatus } from "../v3Bridge.ts"

/** The close code the learner's object sends for a course the learner isn't enrolled in. */
const CLOSE_UNKNOWN_COURSE = 4404

const decodeChange = Schema.decodeUnknownEffect(Schema.fromJsonString(LiveChange))

/** The session socket's address on the page's own origin. */
const liveUrl = (courseId: string) => {
  const { protocol, host } = globalThis.location
  return `${protocol === "https:" ? "wss" : "ws"}://${host}/api/live?course=${encodeURIComponent(courseId)}`
}

/** What one live socket says, until it drops. A drop fails with status 0, and an unknown course with 404. */
export const liveChanges = (socket: Socket.Socket) =>
  Stream.fromPull(Socket.readerString(socket)).pipe(
    Stream.mapEffect((text) => decodeChange(text)),
    Stream.map(({ view }) => view),
    Stream.mapError((e) =>
      Socket.isSocketError(e) && e.reason._tag === "SocketCloseError" && e.reason.code === CLOSE_UNKNOWN_COURSE
        ? new ApiFailed({ status: 404 })
        : new ApiFailed({ status: 0 })
    ),
    // The server never ends the socket on purpose, so an end is a drop too.
    Stream.concat(Stream.fail(new ApiFailed({ status: 0 }))),
    Stream.scoped
  )

/** The session page's I/O: the course, and word of each change to it. */
export class SessionFeed extends Context.Service<SessionFeed, {
  readonly course: (courseId: CourseId) => Effect.Effect<CourseView, ApiFailed>
  /** The latest session's status, when the socket opens and each time the learner's store moves. */
  readonly changes: (courseId: CourseId) => Stream.Stream<SessionStatus | null, ApiFailed>
}>()("tutor/web/SessionFeed") {
  static readonly layerHttp = Layer.effect(
    SessionFeed,
    Effect.gen(function*() {
      const client = yield* ApiClient
      const sockets = yield* Socket.WebSocketConstructor
      return {
        course: (courseId) => asApiFailed(client.read.get_course({ params: { courseId } })),
        changes: (courseId) =>
          Stream.unwrap(
            Socket.makeWebSocket(liveUrl(courseId), { openTimeout: "10 seconds" }).pipe(
              Effect.map(liveChanges),
              Effect.provideService(Socket.WebSocketConstructor, sockets)
            )
          ).pipe(Stream.map(({ session }) => session))
      }
    })
  ).pipe(Layer.provide(ApiClient.layer))
}
