/**
 * POST /api/agent/turn: one turn with the hosted tutor, streamed to the session page as Server-Sent Events. Each event
 * is named for its `AgentStreamEvent` tag and carries the event as JSON. The stream ends after `Done` or `Failed`, and
 * stops the turn, model call and tools included, when the page goes away.
 */
import { Cause, Effect, Layer, Option, Schema, Stream } from "effect"
import { HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"
import { AgentStreamEvent, TutorAgent, type TurnServices } from "@tutor/agent"
import { CurrentPrincipal } from "@tutor/core"
import { CourseId, SessionHandle } from "@tutor/domain"
import { problem, WebAuthMiddleware } from "../auth/middleware.ts"

/** What the page sends: the course it is on, its open session if any, and what the learner wrote. */
export const TurnBody = Schema.Struct({
  courseId: CourseId,
  sessionId: Schema.optionalKey(SessionHandle),
  message: Schema.String.check(
    Schema.makeFilter((text: string) => text.trim().length > 0 || "it is empty"),
    Schema.isMaxLength(4000)
  )
})
export type TurnBody = typeof TurnBody.Type

const STREAM_HEADERS = { "cache-control": "no-store", "x-accel-buffering": "no" }
const FAILED_ON_OUR_SIDE: AgentStreamEvent = {
  _tag: "Failed",
  error: "TurnFailed",
  message: "The turn stopped on our side. Fix: send your message again."
}

const encodeEvent = Schema.encodeEffect(Schema.fromJsonString(AgentStreamEvent))

/** One SSE message. JSON on one line has no line breaks in it, so `data` is always a single line. */
const message = (event: string, data: string) => `event: ${event}\ndata: ${data}\n\n`
const frame = (event: AgentStreamEvent) => Effect.map(encodeEvent(event), (data) => message(event._tag, data))
const frameFailed = message("Failed", JSON.stringify(FAILED_ON_OUR_SIDE))

/** Frames a turn's events. Anything that stops it but the page leaving ends it with a `Failed` frame of its own. */
const frames = <R>(events: Stream.Stream<AgentStreamEvent, never, R>) =>
  events.pipe(
    Stream.mapEffect(frame),
    Stream.catchCause((cause) =>
      Cause.hasInterruptsOnly(cause)
        ? Stream.fromEffect(Effect.interrupt)
        : Stream.fromEffect(Effect.as(Effect.logError("An agent turn's stream failed", cause), frameFailed))
    ),
    Stream.encodeText
  )

const turn = Effect.gen(function* () {
  const body = yield* Effect.option(HttpServerRequest.schemaBodyJson(TurnBody))
  if (Option.isNone(body)) {
    return problem(422, "invalid_turn", "A turn needs a courseId and a message of at most 4000 characters.")
  }
  const principal = yield* CurrentPrincipal
  const agent = yield* TutorAgent
  // The turn outlives this handler, so it takes the request's services with it.
  const services = yield* Effect.context<TurnServices>()
  const events = agent.turn({
    learnerId: principal.learnerId,
    courseId: body.value.courseId,
    sessionId: Option.fromUndefinedOr(body.value.sessionId),
    message: body.value.message
  })
  return HttpServerResponse.stream(frames(events).pipe(Stream.provideContext(services)), {
    contentType: "text/event-stream",
    headers: STREAM_HEADERS
  })
})

/** The hosted tutor's route, behind the web app's sign-in and same-site checks. */
export const AgentRoutes = HttpRouter.add("POST", "/api/agent/turn", turn).pipe(Layer.provide(WebAuthMiddleware.layer))
