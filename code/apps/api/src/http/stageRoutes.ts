import { Context, Effect, Layer, Schema } from "effect"
import { HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"
import type { HttpServerError } from "effect/http/HttpServerError"
import { CurrentPrincipal, type Principal, rejected } from "@tutor/core"
import { StageCapabilities, StageUpdated, UpdateStage, updateStage } from "@tutor/core/capabilities/stage"
import {
  AnswerSubmitted,
  CourseStage,
  RemoveOwnNode,
  StageStore,
  SteerSession,
  SubmitAnswer
} from "@tutor/core/ports/StageStore"
import { CourseId, type IdempotencyConflict, SessionClosed, SessionHandle } from "@tutor/domain"
import {
  BeatId,
  type BeatNotCurrent,
  type BeatRejected,
  OwnNode,
  type StageFull,
  StageSteer,
  type UnknownBeat,
  type UnknownNode
} from "@tutor/domain/beat"
import { problem, WebAuthMiddleware } from "../auth/middleware.ts"

/**
 * Each learner's stage, for whoever is calling. The store itself tells the learner's open pages about a write, once
 * it's in: `StageStore.over` takes the callback that does, and the learner's object gives it `LiveHub`.
 */
export class Stages extends Context.Service<Stages, { readonly of: (caller: Principal) => StageStore["Service"] }>()(
  "@tutor/api/http/stageRoutes/Stages"
) {}

/** Gives each call the stage of whoever is calling. Combine it with the middleware that says who that is. */
export const StageMiddleware = HttpRouter.middleware<{ provides: StageStore }>()(
  Effect.map(
    Stages,
    (stages) => (effect) =>
      Effect.flatMap(CurrentPrincipal, (caller) => Effect.provideService(effect, StageStore, stages.of(caller)))
  )
)

type StageFailure =
  | SessionClosed
  | IdempotencyConflict
  | UnknownBeat
  | UnknownNode
  | BeatNotCurrent
  | BeatRejected
  | StageFull

const STATUS: Record<StageFailure["_tag"], number> = {
  UnknownBeat: 404,
  UnknownNode: 404,
  SessionClosed: 409,
  BeatNotCurrent: 409,
  IdempotencyConflict: 409,
  BeatRejected: 422,
  StageFull: 403
}

const refusal = (error: StageFailure | Schema.SchemaError | HttpServerError): HttpServerResponse.HttpServerResponse => {
  switch (error._tag) {
    case "HttpServerError":
      return problem(400, "bad_request", "The body isn't JSON. Fix: send the call as a JSON object.")
    case "SchemaError": {
      const { _tag, message } = rejected(error)
      return problem(422, _tag, message)
    }
    default:
      return problem(STATUS[error._tag], error._tag, error.message)
  }
}

/** A route's answer as JSON, or its refusal with a status and what to do about it. */
const answered = <A, E extends StageFailure | Schema.SchemaError | HttpServerError, R>(
  schema: Schema.Codec<A, unknown>,
  call: Effect.Effect<A, E, R>
) => {
  const encode = HttpServerResponse.schemaJson(Schema.toCodecJson(schema))
  return Effect.matchEffect(call, {
    onFailure: (error) => Effect.succeed(refusal(error)),
    onSuccess: (value) => Effect.orDie(encode(value, { headers: { "cache-control": "no-store" } }))
  })
}

const inCourse = HttpRouter.schemaPathParams(Schema.Struct({ courseId: CourseId }))

/** The session a page means: the one it names, or else the one open on the course. */
const sessionOf = Effect.fnUntraced(function* (named: SessionHandle | undefined) {
  const { courseId } = yield* inCourse
  if (named !== undefined) return named
  const { sessionId } = yield* StageStore.use((stage) => stage.courseStage({ courseId }))
  return sessionId ?? (yield* new SessionClosed({ session: courseId }))
})

// A page says which session it's showing, so an answer can't land in one that opened since.
const named = { sessionId: Schema.optionalKey(SessionHandle) }
const AnswerBody = Schema.Struct({ ...SubmitAnswer.fields, ...named })
const SteerBody = Schema.Struct({ ...SteerSession.fields, ...named })

/** GET /api/sessions/:courseId/stage: the open session's beats, the learner's own nodes, and their pending answer. */
const stage = answered(
  CourseStage,
  Effect.flatMap(inCourse, (input) => StageStore.use((store) => store.courseStage(input)))
)

/** POST /api/sessions/:courseId/answers: what the learner picked, selected or wrote. */
const answers = answered(
  AnswerSubmitted,
  Effect.gen(function* () {
    const body = yield* HttpServerRequest.schemaBodyJson(AnswerBody)
    const sessionId = yield* sessionOf(body.sessionId)
    return yield* StageStore.use((store) => store.submitAnswer({ ...body, sessionId }))
  })
)

/** POST /api/sessions/:courseId/steer: harder, easier, or just tell me. */
const steer = answered(
  StageSteer,
  Effect.gen(function* () {
    const { sessionId: asked, signal } = yield* HttpServerRequest.schemaBodyJson(SteerBody)
    const sessionId = yield* sessionOf(asked)
    return yield* StageStore.use((store) => store.steerSession({ sessionId, signal }))
  })
)

/** DELETE /api/sessions/:courseId/own-nodes/:nodeId: takes one of the learner's own off the map. Answers what went. */
const removeOwn = answered(
  OwnNode,
  Effect.gen(function* () {
    const { nodeId } = yield* HttpRouter.schemaPathParams(Schema.Struct({ nodeId: RemoveOwnNode.fields.nodeId }))
    const sessionId = yield* sessionOf(undefined)
    return yield* StageStore.use((store) => store.removeOwnNode({ sessionId, nodeId }))
  })
)

const { beatId: _, sessionId: _session, ...changes } = UpdateStage.fields
const inBeat = HttpRouter.schemaPathParams(Schema.Struct({ sessionId: SessionHandle, beatId: BeatId }))

/** PATCH /api/sessions/:sessionId/beats/:beatId: `update_stage` over HTTP, which a contract has no method for. */
const PatchBeat = Layer.unwrap(
  Effect.map(updateStage.service, (run) =>
    HttpRouter.add(
      "PATCH",
      "/api/sessions/:sessionId/beats/:beatId",
      answered(
        StageUpdated,
        Effect.gen(function* () {
          const body = yield* HttpServerRequest.schemaBodyJson(Schema.Struct(changes))
          return yield* run({ ...body, ...(yield* inBeat) })
        })
      )
    )
  )
).pipe(Layer.provide(StageCapabilities))

/** The stage, for the signed-in learner's own pages. */
export const StageRoutes = Layer.mergeAll(
  HttpRouter.add("GET", "/api/sessions/:courseId/stage", stage),
  // `submit_answer` has this same path, and the router refuses to start with two. A wildcard serves its bare path only
  // where no other route does, so either can be mounted without the other, or both. Nothing is below the path itself.
  HttpRouter.add(
    "POST",
    "/api/sessions/:courseId/answers/*",
    Effect.flatMap(HttpRouter.params, ({ "*": below }) =>
      below ? Effect.succeed(problem(404, "not_found", "No such call.")) : answers
    )
  ),
  HttpRouter.add("POST", "/api/sessions/:courseId/steer", steer),
  HttpRouter.add("DELETE", "/api/sessions/:courseId/own-nodes/:nodeId", removeOwn),
  PatchBeat
).pipe(Layer.provide(StageMiddleware.combine(WebAuthMiddleware).layer))
