import { Effect, Layer } from "effect"
import { Headers, HttpRouter, HttpServerResponse } from "effect/http"
import * as HttpApiScalar from "effect/http-api/HttpApiScalar"
import { routeHttpApi } from "@tutor/capability"
import { HttpCapabilities, TutorApi, TutorApiHandlers } from "@tutor/core"
import { CallersMiddleware } from "../auth/callers.ts"
import { WorkerConfig } from "../config.ts"
import { isLocalStage } from "../site.ts"
import { BillingCapabilities } from "./billingRoutes.ts"
import { Authoring } from "./authoring.ts"
import { HostedTutor } from "./hostedTutor.ts"
import { BeatChecks } from "./studioRoutes.ts"

/** Every answer is one learner's, so nothing between here and them may keep it, or hold a stream back to buffer it. */
const PrivateAnswers = HttpRouter.middleware((answer) =>
  Effect.map(
    answer,
    HttpServerResponse.setHeaders(Headers.fromInput({ "cache-control": "no-store", "x-accel-buffering": "no" }))
  )
)

/** The typed API under /api, for our own pages by cookie and for the learner's own devices by token. */
export const ApiRoutes = routeHttpApi(TutorApi).pipe(
  Layer.provide(TutorApiHandlers),
  Layer.provide(Layer.mergeAll(HttpCapabilities, BillingCapabilities, HostedTutor, Authoring, BeatChecks)),
  Layer.provide(PrivateAnswers.combine(CallersMiddleware).layer)
)

/** An API reference at /api/docs, on a developer's own stage only. */
export const ApiDocs = Layer.unwrap(
  Effect.map(WorkerConfig, ({ stage }) =>
    isLocalStage(stage) ? HttpApiScalar.layer(TutorApi, { path: "/api/docs" }) : Layer.empty
  )
)
