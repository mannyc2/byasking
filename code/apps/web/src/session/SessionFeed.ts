import { Context, Effect, Layer, Option, Schema, Stream } from "effect"
import * as Socket from "effect/socket/Socket"
import { LiveChange } from "@tutor/core/live"
import type { CourseView } from "@tutor/core/views"
import type { CourseId } from "@tutor/domain"
import { ApiClient, ApiFailed, asApiFailed } from "../services/apiClient.ts"

const decodeChange = Schema.decodeUnknownOption(Schema.fromJsonString(LiveChange))

/**
 * Whether a frame says the course moved. The page shows no diagrams yet, and an import's checks move the course as they
 * are recorded. A frame it can't read is news from a newer server, not a drop.
 */
const isMove = (frame: string) => Option.exists(decodeChange(frame), ({ _tag }) => _tag === "ProjectionChanged")

/** The session socket's address on the page's own origin. */
const liveUrl = (courseId: string) => {
  const { protocol, host } = globalThis.location
  return `${protocol === "https:" ? "wss" : "ws"}://${host}/api/live?course=${encodeURIComponent(courseId)}`
}

/**
 * Word of each change to the course, until the socket drops, which fails with status 0. The first word comes as the
 * socket opens: the course may have moved while nobody was listening.
 */
export const liveChanges = (socket: Socket.Socket): Stream.Stream<void, ApiFailed> =>
  Stream.unwrap(
    Effect.map(Socket.readerString(socket), (pull) =>
      Stream.concat(
        Stream.succeed(undefined),
        Stream.fromPull(Effect.succeed(pull)).pipe(
          Stream.filter(isMove),
          Stream.map(() => undefined)
        )
      )
    )
  ).pipe(
    Stream.mapError(() => new ApiFailed({ status: 0 })),
    // The server never ends the socket on purpose, so an end is a drop too.
    Stream.concat(Stream.fail(new ApiFailed({ status: 0 }))),
    Stream.scoped
  )

/** The session page's I/O: the course, and word of each change to it. */
export class SessionFeed extends Context.Service<
  SessionFeed,
  {
    readonly course: (courseId: CourseId) => Effect.Effect<CourseView, ApiFailed>
    /** Gives a value when the socket opens and each time the course moves. */
    readonly changes: (courseId: CourseId) => Stream.Stream<void, ApiFailed>
  }
>()("@tutor/web/session/SessionFeed") {
  static readonly layerHttp = Layer.effect(
    SessionFeed,
    Effect.gen(function* () {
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
          )
      }
    })
  ).pipe(Layer.provide(ApiClient.layer))
}
