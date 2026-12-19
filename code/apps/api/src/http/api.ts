import { Effect, Layer } from "effect"
import * as HttpApiScalar from "effect/http-api/HttpApiScalar"
import { routeHttpApi } from "@tutor/capability"
import { Capabilities, TutorApi, TutorApiHandlers } from "@tutor/core"
import { WebAuthMiddleware } from "../auth/middleware.ts"
import { WorkerConfig } from "../config.ts"
import { isLocalStage } from "../site.ts"

/** The typed web API under /api, for the signed-in learner. */
export const ApiRoutes = routeHttpApi(TutorApi).pipe(
  Layer.provide(TutorApiHandlers),
  Layer.provide(Capabilities),
  Layer.provide(WebAuthMiddleware.layer)
)

/** An API reference at /api/docs, on a developer's own stage only. */
export const ApiDocs = Layer.unwrap(
  Effect.map(WorkerConfig, ({ stage }) =>
    isLocalStage(stage) ? HttpApiScalar.layer(TutorApi, { path: "/api/docs" }) : Layer.empty
  )
)
