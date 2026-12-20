import { Effect, Layer } from "effect"
import { Query } from "effect/ui"
import { CourseList } from "@tutor/core/capabilities/courses"
import { CourseView, DueReviews, SkillHistory } from "@tutor/core/views"
import { CourseId, SkillId } from "@tutor/domain"
import { ApiClient, ApiFailed, asApiFailed } from "./apiClient.ts"

export class ListCourses extends Query.Service<ListCourses>()("tutor/web/ListCourses", {
  success: CourseList,
  error: ApiFailed,
  staleTime: "10 seconds"
}) {
  static readonly layer = this.toLayer(Effect.map(ApiClient, (client) => () => asApiFailed(client.read.list_courses())))
}

/** As many due reviews as one answer holds. */
export const MOST_DUE = 100

export class GetDueReviews extends Query.Service<GetDueReviews>()("tutor/web/GetDueReviews", {
  success: DueReviews,
  error: ApiFailed,
  staleTime: "10 seconds"
}) {
  static readonly layer = this.toLayer(
    Effect.map(ApiClient, (client) => () => asApiFailed(client.read.get_due_reviews({ query: { limit: MOST_DUE } })))
  )
}

export class GetCourse extends Query.Service<GetCourse>()("tutor/web/GetCourse", {
  args: { courseId: CourseId },
  success: CourseView,
  error: ApiFailed,
  staleTime: "10 seconds"
}) {
  static readonly layer = this.toLayer(
    Effect.map(
      ApiClient,
      (client) =>
        ({ courseId }) =>
          asApiFailed(client.read.get_course({ params: { courseId } }))
    )
  )
}

/** As many checks of one skill as one answer holds. */
export const MOST_CHECKS = 50

/** One skill's checks and level changes, newest first. */
export class GetSkillHistory extends Query.Service<GetSkillHistory>()("tutor/web/GetSkillHistory", {
  args: { courseId: CourseId, skillId: SkillId },
  success: SkillHistory,
  error: ApiFailed,
  staleTime: "10 seconds"
}) {
  static readonly layer = this.toLayer(
    Effect.map(
      ApiClient,
      (client) =>
        ({ courseId, skillId }) =>
          asApiFailed(client.read.get_skill_history({ query: { courseId, skillId, limit: MOST_CHECKS } }))
    )
  )
}

/** Every read the pages make, over the typed client. Only HttpClient is left for the entry module. */
export const ReadsLive = Layer.mergeAll(
  ListCourses.layer,
  GetDueReviews.layer,
  GetCourse.layer,
  GetSkillHistory.layer
).pipe(Layer.provideMerge(ApiClient.layer))
