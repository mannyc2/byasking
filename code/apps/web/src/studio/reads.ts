/** What the studio reads, as queries over `StudioApi`, so each panel shows what it last had while it reads again. */
import { CourseDetails, SourceList } from "@tutor/core/capabilities/coursePages"
import { CourseId } from "@tutor/domain"
import { Effect } from "effect"
import { Query } from "effect/ui"
import { ApiFailed } from "@tutor/core/client"
import { StudioApi } from "./api.ts"

/** The course's texts. */
export class StudioSources extends Query.Service<StudioSources>()("tutor/web/studio/StudioSources", {
  args: { courseId: CourseId },
  success: SourceList,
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
