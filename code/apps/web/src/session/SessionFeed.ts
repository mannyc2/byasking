import { Context, Effect, Layer, Option, Schema, Stream } from "effect"
import { HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http"
import * as Socket from "effect/socket/Socket"
import { LiveChange } from "@tutor/core/live"
import { AnswerSubmitted, CourseStage, SteerSession, SubmitAnswer } from "@tutor/core/ports/StageStore"
import type { CourseView } from "@tutor/core/views"
import type { CourseId } from "@tutor/domain"
import { type NodeId, OwnNode, StageSteer } from "@tutor/domain/beat"
import { ApiClient, ApiFailed, asApiFailed } from "../services/apiClient.ts"

const decodeChange = Schema.decodeUnknownOption(Schema.fromJsonString(LiveChange))

/**
 * Whether a frame says the course or its stage moved. An import's checks move the course as they are recorded. A frame
 * it can't read is news from a newer server, not a drop.
 */
const isMove = (frame: string) =>
  Option.exists(decodeChange(frame), ({ _tag }) => _tag === "ProjectionChanged" || _tag === "DiagramChanged")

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

/** A course with no session open, and nothing of the learner's on its map. */
export const emptyStage = (courseId: CourseId): CourseStage => ({
  courseId,
  sessionId: null,
  beats: [],
  ownNodes: [],
  pendingAnswer: null,
  steer: null
})

/** The session page's I/O: the course and its stage, word of each change to them, and what the learner sends back. */
export class SessionFeed extends Context.Service<
  SessionFeed,
  {
    readonly course: (courseId: CourseId) => Effect.Effect<CourseView, ApiFailed>
    readonly stage: (courseId: CourseId) => Effect.Effect<CourseStage, ApiFailed>
    /** Gives a value when the socket opens and each time the course or its stage moves. */
    readonly changes: (courseId: CourseId) => Stream.Stream<void, ApiFailed>
    readonly answer: (courseId: CourseId, answer: SubmitAnswer) => Effect.Effect<AnswerSubmitted, ApiFailed>
    readonly steer: (courseId: CourseId, steer: SteerSession) => Effect.Effect<StageSteer, ApiFailed>
    readonly removeOwnNode: (courseId: CourseId, nodeId: NodeId) => Effect.Effect<OwnNode, ApiFailed>
  }
>()("@tutor/web/session/SessionFeed") {
  static readonly layerHttp = Layer.effect(
    SessionFeed,
    Effect.gen(function* () {
      const client = yield* ApiClient
      const sockets = yield* Socket.WebSocketConstructor
      const http = HttpClient.filterStatusOk(yield* HttpClient.HttpClient)
      const path = (courseId: CourseId, rest: string) => `/api/sessions/${encodeURIComponent(courseId)}/${rest}`
      return {
        course: (courseId) => asApiFailed(client.read.get_course({ params: { courseId } })),
        stage: (courseId) =>
          http.get(path(courseId, "stage")).pipe(
            Effect.flatMap(HttpClientResponse.schemaBodyJson(CourseStage)),
            asApiFailed,
            // The course says whether it's there. A server with no stage for it has nothing to show on one.
            Effect.catchIf(
              ({ status }) => status === 404,
              () => Effect.succeed(emptyStage(courseId))
            )
          ),
        changes: (courseId) =>
          Stream.unwrap(
            Socket.makeWebSocket(liveUrl(courseId), { openTimeout: "10 seconds" }).pipe(
              Effect.map(liveChanges),
              Effect.provideService(Socket.WebSocketConstructor, sockets)
            )
          ),
        answer: (courseId, answer) =>
          HttpClientRequest.post(path(courseId, "answers")).pipe(
            HttpClientRequest.schemaBodyJson(SubmitAnswer)(answer),
            Effect.flatMap(http.execute),
            Effect.flatMap(HttpClientResponse.schemaBodyJson(AnswerSubmitted)),
            asApiFailed
          ),
        steer: (courseId, steer) =>
          HttpClientRequest.post(path(courseId, "steer")).pipe(
            HttpClientRequest.schemaBodyJson(SteerSession)(steer),
            Effect.flatMap(http.execute),
            Effect.flatMap(HttpClientResponse.schemaBodyJson(StageSteer)),
            asApiFailed
          ),
        removeOwnNode: (courseId, nodeId) =>
          http
            .del(path(courseId, `own-nodes/${encodeURIComponent(nodeId)}`))
            .pipe(Effect.flatMap(HttpClientResponse.schemaBodyJson(OwnNode)), asApiFailed)
      }
    })
  ).pipe(Layer.provide(ApiClient.layer))
}
