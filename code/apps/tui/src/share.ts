/** Sharing one of the learner's own courses: who can learn from it now, and the way to change that. */
import { SharedCourse } from "@tutor/core/capabilities/catalogue"
import { apiCommand, calling } from "@tutor/client/api"
import { ApiFailed, asApiFailed } from "@tutor/core/client"
import { CourseId } from "@tutor/domain"
import { Effect, Layer, Schema } from "effect"
import { Query } from "effect/ui"
import { BrowseCatalogue } from "@tutor/client/courses"

/** Null for a course that was never shared, which only its owner has. */
export class GetShared extends Query.Service<GetShared>()("tutor/tui/GetShared", {
  args: { courseId: CourseId },
  success: Schema.NullOr(SharedCourse),
  error: ApiFailed,
  staleTime: "1 minute"
}) {
  static readonly layer = this.toLayer(
    calling(({ open }, params) =>
      asApiFailed(open.get_shared_course({ params })).pipe(
        Effect.map(({ course }) => course),
        Effect.catchIf(
          ({ status }) => status === 404,
          () => Effect.succeed(null)
        )
      )
    )
  )
}

export class PublishCourse extends apiCommand<PublishCourse>()("manage", "publish_course", {
  mode: "switch",
  invalidates: () => [GetShared, BrowseCatalogue]
}) {}

export const ShareLive = Layer.mergeAll(GetShared.layer, PublishCourse.layer)
