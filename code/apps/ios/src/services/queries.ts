/** The reads every part of the app shares: the courses, what's due, one course, one skill's history, who's signed in. */
import { CourseList } from "@tutor/core/capabilities/courses"
import { CourseView, DueReviews, SkillHistory } from "@tutor/core/views"
import { Agent, CourseId, SkillId } from "@tutor/domain"
import { Effect, Layer, Schema } from "effect"
import { Query } from "effect/ui"
import { ApiClient, ApiFailed, asApiFailed, get, jsonCall, onHttp } from "./api.ts"

export class ListCourses extends Query.Service<ListCourses>()("tutor/ios/ListCourses", {
  success: CourseList,
  error: ApiFailed,
  staleTime: "10 seconds"
}) {
  static readonly layer = this.toLayer(Effect.map(ApiClient, (client) => () => asApiFailed(client.read.list_courses())))
}

/** As many due reviews as one answer holds. */
export const MOST_DUE = 100

export class GetDueReviews extends Query.Service<GetDueReviews>()("tutor/ios/GetDueReviews", {
  success: DueReviews,
  error: ApiFailed,
  staleTime: "10 seconds"
}) {
  static readonly layer = this.toLayer(
    Effect.map(ApiClient, (client) => () => asApiFailed(client.read.get_due_reviews({ query: { limit: MOST_DUE } })))
  )
}

export class GetCourse extends Query.Service<GetCourse>()("tutor/ios/GetCourse", {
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
export class GetSkillHistory extends Query.Service<GetSkillHistory>()("tutor/ios/GetSkillHistory", {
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

/** Who the token signs in as, from /api/me. */
export const Me = Schema.Struct({ email: Schema.NullOr(Schema.String) })
export type Me = typeof Me.Type

export class GetMe extends Query.Service<GetMe>()("tutor/ios/GetMe", {
  success: Me,
  error: ApiFailed,
  staleTime: "30 seconds"
}) {
  static readonly layer = this.toLayer(onHttp(() => jsonCall(Me, get("/api/me"))))
}

/** The agents that can reach the learner's courses, the latest let in first, and the address to give another. */
export const Agents = Schema.Struct({ agents: Schema.Array(Agent), address: Schema.String })
export type Agents = typeof Agents.Type

/** Who can reach the learner's courses. Today asks again while its connect sheet is open. */
export class GetAgents extends Query.Service<GetAgents>()("tutor/ios/GetAgents", {
  success: Agents,
  error: ApiFailed,
  staleTime: "5 seconds"
}) {
  static readonly layer = this.toLayer(onHttp(() => jsonCall(Agents, get("/api/agents"))))
}

/** Every shared read, over the typed client. Only HttpClient is left for the root to provide. */
export const ReadsLive = Layer.mergeAll(
  ListCourses.layer,
  GetDueReviews.layer,
  GetCourse.layer,
  GetSkillHistory.layer,
  GetMe.layer,
  GetAgents.layer
).pipe(Layer.provideMerge(ApiClient.layer))
