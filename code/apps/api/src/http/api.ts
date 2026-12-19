import { Effect, Layer } from "effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import * as HttpApiScalar from "effect/http-api/HttpApiScalar"
import { CurrentPrincipal, getCourse, getDueReviews, LearnerStore, listCourses } from "@tutor/core"
import { WebAuthMiddleware } from "../auth/middleware.ts"
import { WorkerConfig } from "../config.ts"
import { isLocalStage } from "../site.ts"
import { DecodeErrorsLive, TutorApi } from "../v3Bridge.ts"

/**
 * The read calls, answered by the learner's own store.
 * INTEGRATION: replace with the group layers @tutor/capability projects from the contracts.
 */
// lint-allow no-hand-rolled-surface: a stand-in until capability's toHttpApi lands
const ReadLive = HttpApiBuilder.group(TutorApi, "read", (handlers) =>
  handlers
    .handle("list_courses", () => Effect.flatMap(LearnerStore, (store) => store.call(listCourses, {})))
    .handle("get_course", ({ params }) => Effect.flatMap(LearnerStore, (store) => store.call(getCourse, params)))
    .handle("get_due_reviews", () => Effect.flatMap(LearnerStore, (store) => Effect.orDie(store.call(getDueReviews, {}))))
    .handle("whoami", () => Effect.map(CurrentPrincipal, ({ client, learnerId, scopes, timeZone }) => ({
      learnerId, client, scopes, timeZone
    }))))

/** The typed web API under /api, for the signed-in learner. */
// lint-allow no-hand-rolled-surface: a stand-in until capability's toHttpApi lands
export const ApiRoutes = HttpApiBuilder.layer(TutorApi).pipe(
  Layer.provide(ReadLive),
  Layer.provide(DecodeErrorsLive),
  Layer.provide(WebAuthMiddleware.layer)
)

/** An API reference at /api/docs, on a developer's own stage only. */
export const ApiDocs = Layer.unwrap(
  Effect.map(WorkerConfig, ({ stage }) =>
    isLocalStage(stage) ? HttpApiScalar.layer(TutorApi, { path: "/api/docs" }) : Layer.empty)
)
