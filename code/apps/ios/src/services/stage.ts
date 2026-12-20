/**
 * What a session sends and reads besides its socket: the course and what's on
 * its stage, the learner's answers, steers and the nodes they take off the
 * map. An answer that gets no reply at all is held in the outbox under its
 * own event id, so once it's sent it counts once, however often it's tried.
 */
import { AnswerSubmitted, CourseStage, SteerSession, SubmitAnswer } from "@tutor/core/ports/StageStore"
import type { CourseView } from "@tutor/core/views"
import { CourseId, EventId, SessionHandle } from "@tutor/domain"
import { AnswerContent, BeatId, NodeId, OwnNode, StageSteer, SteerSignal } from "@tutor/domain/beat"
import { Context, Effect, Layer, Schema } from "effect"
import { HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http"
import { Command } from "effect/ui"
import { ApiClient, ApiFailed, asApiFailed, isOffline } from "./api.ts"
import { newEventId } from "./ids.ts"
import { Outbox } from "./outbox.ts"

/** A path under the course's session: `/api/sessions/logic/stage`. */
export const sessionPath = (courseId: CourseId, rest: string) => `/api/sessions/${encodeURIComponent(courseId)}/${rest}`

/** A course with no session open, and nothing of the learner's on its map. */
export const emptyStage = (courseId: CourseId): CourseStage => ({
  courseId,
  sessionId: null,
  beats: [],
  ownNodes: [],
  pendingAnswer: null,
  steer: null
})

/** The session's calls, on the app's authenticated HttpClient. */
export class SessionFeed extends Context.Service<
  SessionFeed,
  {
    readonly course: (courseId: CourseId) => Effect.Effect<CourseView, ApiFailed>
    readonly stage: (courseId: CourseId) => Effect.Effect<CourseStage, ApiFailed>
    readonly answer: (courseId: CourseId, answer: SubmitAnswer) => Effect.Effect<AnswerSubmitted, ApiFailed>
    readonly steer: (courseId: CourseId, steer: SteerSession) => Effect.Effect<StageSteer, ApiFailed>
    readonly removeOwnNode: (courseId: CourseId, nodeId: NodeId) => Effect.Effect<OwnNode, ApiFailed>
  }
>()("@tutor/ios/services/stage/SessionFeed") {
  static readonly layer = Layer.effect(
    SessionFeed,
    Effect.gen(function* () {
      const client = yield* ApiClient
      const http = HttpClient.filterStatusOk(yield* HttpClient.HttpClient)
      const posted = <A, I>(path: string, body: Schema.Codec<I, unknown>, value: I, answer: Schema.Codec<A, unknown>) =>
        HttpClientRequest.post(path).pipe(
          HttpClientRequest.schemaBodyJson(body)(value),
          Effect.flatMap(http.execute),
          Effect.flatMap(HttpClientResponse.schemaBodyJson(answer)),
          asApiFailed
        )
      return {
        course: (courseId) => asApiFailed(client.read.get_course({ params: { courseId } })),
        stage: (courseId) =>
          http.get(sessionPath(courseId, "stage")).pipe(
            Effect.flatMap(HttpClientResponse.schemaBodyJson(CourseStage)),
            asApiFailed,
            // The course says whether it's there. A server with no stage for it has nothing on one.
            Effect.catchIf(
              ({ status }) => status === 404,
              () => Effect.succeed(emptyStage(courseId))
            )
          ),
        answer: (courseId, answer) => posted(sessionPath(courseId, "answers"), SubmitAnswer, answer, AnswerSubmitted),
        steer: (courseId, steer) => posted(sessionPath(courseId, "steer"), SteerSession, steer, StageSteer),
        removeOwnNode: (courseId, nodeId) =>
          http
            .del(sessionPath(courseId, `own-nodes/${encodeURIComponent(nodeId)}`))
            .pipe(Effect.flatMap(HttpClientResponse.schemaBodyJson(OwnNode)), asApiFailed)
      }
    })
  ).pipe(Layer.provide(ApiClient.layer))
}

/** An answer the API refused, or that may not have arrived. Sent again under the same id, it counts once. */
export class AnswerNotSent extends Schema.TaggedError<AnswerNotSent, { readonly brand: unique symbol }>()(
  "AnswerNotSent",
  { eventId: EventId, status: Schema.Int }
) {}

/** How an answer went: it arrived, or it waits in the outbox for the network. */
export const AnswerSent = Schema.Struct({ held: Schema.Boolean })

const asJson = Schema.decodeUnknownEffect(Schema.Json)

export class SendAnswer extends Command.Service<SendAnswer>()("tutor/ios/SendAnswer", {
  args: {
    courseId: CourseId,
    sessionId: SessionHandle,
    beatId: BeatId,
    content: AnswerContent,
    /** The id of a try that failed, to send the same answer again. `null` for a new one. */
    again: Schema.NullOr(EventId)
  },
  success: AnswerSent,
  error: AnswerNotSent
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const feed = yield* SessionFeed
      const outbox = yield* Outbox
      return ({ again, beatId, content, courseId, sessionId }) =>
        Effect.gen(function* () {
          const eventId = again ?? (yield* newEventId)
          const answer: SubmitAnswer = { eventId, sessionId, beatId, ...content }
          const sent = yield* Effect.result(feed.answer(courseId, answer))
          if (sent._tag === "Success") return { held: false }
          if (!isOffline(sent.failure)) return yield* new AnswerNotSent({ eventId, status: sent.failure.status })
          // No reply at all: it goes when the network is back, under the same id.
          const body = yield* Effect.orDie(Effect.flatMap(Schema.encodeEffect(SubmitAnswer)(answer), asJson))
          yield* outbox.hold({
            id: eventId,
            label: "your answer",
            method: "POST",
            path: sessionPath(courseId, "answers"),
            body
          })
          return { held: true }
        })
    })
  )
}

export class SendSteer extends Command.Service<SendSteer>()("tutor/ios/SendSteer", {
  args: { courseId: CourseId, sessionId: SessionHandle, signal: SteerSignal },
  success: Schema.Void,
  error: ApiFailed
}) {
  static readonly layer = this.toLayer(
    Effect.map(
      SessionFeed,
      (feed) =>
        ({ courseId, ...steer }) =>
          Effect.asVoid(feed.steer(courseId, steer))
    )
  )
}

/** Takes one of the learner's own nodes off the map. The stage says so once it has. */
export class RemoveOwnNode extends Command.Service<RemoveOwnNode>()("tutor/ios/RemoveOwnNode", {
  args: { courseId: CourseId, nodeId: NodeId },
  success: Schema.Void,
  error: ApiFailed
}) {
  static readonly layer = this.toLayer(
    Effect.map(
      SessionFeed,
      (feed) =>
        ({ courseId, nodeId }) =>
          Effect.asVoid(feed.removeOwnNode(courseId, nodeId))
    )
  )
}
