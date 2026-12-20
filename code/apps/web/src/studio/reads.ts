/** What the studio reads, as queries over `StudioApi`, so each panel shows what it last had while it reads again. */
import { OwnerCounts } from "@tutor/core/capabilities/catalogue"
import { CourseList } from "@tutor/core/capabilities/courses"
import { CourseView } from "@tutor/core/views"
import { CourseId } from "@tutor/domain"
import { Effect } from "effect"
import { Query } from "effect/ui"
import { ApiFailed } from "../services/apiClient.ts"
import { CourseDetails, Sources, StudioApi } from "./api.ts"

/** The owner's own courses, to pick one when the address names none. */
export class StudioCourses extends Query.Service<StudioCourses>()("tutor/web/studio/StudioCourses", {
  success: CourseList,
  error: ApiFailed,
  staleTime: "10 seconds"
}) {
  static readonly layer = this.toLayer(Effect.map(StudioApi, (api) => () => api.listCourses))
}

/** The course being built: its skill map, and the version an edit must name. */
export class StudioCourse extends Query.Service<StudioCourse>()("tutor/web/studio/StudioCourse", {
  args: { courseId: CourseId },
  success: CourseView,
  error: ApiFailed,
  staleTime: "10 seconds"
}) {
  static readonly layer = this.toLayer(
    Effect.map(
      StudioApi,
      (api) =>
        ({ courseId }) =>
          api.getCourse(courseId)
    )
  )
}

export class StudioSources extends Query.Service<StudioSources>()("tutor/web/studio/StudioSources", {
  args: { courseId: CourseId },
  success: Sources,
  error: ApiFailed,
  staleTime: "10 seconds"
}) {
  static readonly layer = this.toLayer(
    Effect.map(
      StudioApi,
      (api) =>
        ({ courseId }) =>
          api.listSources(courseId)
    )
  )
}

/** How many learners are on the course: totals only. */
export class StudioCounts extends Query.Service<StudioCounts>()("tutor/web/studio/StudioCounts", {
  args: { courseId: CourseId },
  success: OwnerCounts,
  error: ApiFailed,
  staleTime: "1 minute"
}) {
  static readonly layer = this.toLayer(
    Effect.map(
      StudioApi,
      (api) =>
        ({ courseId }) =>
          api.counts(courseId)
    )
  )
}

/** The course as the catalogue has it: the version last shared, and every one before. */
export class StudioDetails extends Query.Service<StudioDetails>()("tutor/web/studio/StudioDetails", {
  args: { courseId: CourseId },
  success: CourseDetails,
  error: ApiFailed,
  staleTime: "1 minute"
}) {
  static readonly layer = this.toLayer(
    Effect.map(
      StudioApi,
      (api) =>
        ({ courseId }) =>
          api.details(courseId)
    )
  )
}
