/** Sharing one of the learner's own courses: who can learn from it now, and the way to change that. */
import { CourseId } from "@tutor/domain"
import { SharedCourse, Visibility } from "@tutor/core/capabilities/catalogue"
import { Context, Effect, Layer, Schema } from "effect"
import { HttpClient } from "effect/http"
import { Command, Query } from "effect/ui"
import { ApiFailed, get, id, jsonCall, send } from "./http.ts"
import { BrowseCatalogue } from "./queries.ts"

type Call<A> = Effect.Effect<A, ApiFailed>

export class ShareApi extends Context.Service<
  ShareApi,
  {
    /** The course as the catalogue has it. A 404 means it was never shared. */
    readonly shared: (courseId: CourseId) => Call<SharedCourse>
    readonly publish: (
      courseId: CourseId,
      choice: { readonly visibility: Visibility; readonly rightsConfirmed: boolean }
    ) => Call<SharedCourse>
  }
>()("@tutor/tui/share/ShareApi") {
  static readonly layerHttp = Layer.effect(
    ShareApi,
    Effect.map(HttpClient.HttpClient, (http) => {
      const on = <A>(effect: Effect.Effect<A, ApiFailed, HttpClient.HttpClient>) =>
        Effect.provideService(effect, HttpClient.HttpClient, http)
      const Details = Schema.Struct({ course: SharedCourse })
      return {
        shared: (courseId) =>
          on(Effect.map(jsonCall(Details, get(`/api/catalogue/${id(courseId)}`)), ({ course }) => course)),
        publish: (courseId, choice) =>
          on(jsonCall(SharedCourse, send("POST", `/api/catalogue/${id(courseId)}/publish`, choice)))
      }
    })
  )
}

/** Null for a course that was never shared, which only its owner has. */
export class GetShared extends Query.Service<GetShared>()("tutor/tui/GetShared", {
  args: { courseId: CourseId },
  success: Schema.NullOr(SharedCourse),
  error: ApiFailed,
  staleTime: "1 minute"
}) {
  static readonly layer = this.toLayer(
    Effect.map(
      ShareApi,
      ({ shared }) =>
        ({ courseId }) =>
          Effect.catchIf(
            shared(courseId),
            ({ status }) => status === 404,
            () => Effect.succeed(null)
          )
    )
  )
}

export class PublishCourse extends Command.Service<PublishCourse>()("tutor/tui/PublishCourse", {
  args: { courseId: CourseId, visibility: Visibility, rightsConfirmed: Schema.Boolean },
  success: SharedCourse,
  error: ApiFailed,
  mode: "switch",
  invalidates: () => [GetShared, BrowseCatalogue]
}) {
  static readonly layer = this.toLayer(
    Effect.map(
      ShareApi,
      ({ publish }) =>
        ({ courseId, ...choice }) =>
          publish(courseId, choice)
    )
  )
}

export const ShareLive = Layer.mergeAll(GetShared.layer, PublishCourse.layer)
