/** Every read the screens make. Screens that read the same thing share one answer. */
import { Effect, Layer, Schema } from "effect"
import { Query } from "effect/ui"
import { CatalogueEntry } from "@tutor/core/capabilities/catalogue"
import { FoundPassages, PassageView } from "@tutor/core/capabilities/corpus"
import { CourseList } from "@tutor/core/capabilities/courses"
import { SourceView } from "@tutor/core/ports/CorpusSearch"
import { CourseView, DueReviews, SkillHistory } from "@tutor/core/views"
import { CourseId, EventRecord, SkillId } from "@tutor/domain"
import { Agents, Me, TutorTuiApi } from "./api.ts"
import { ApiFailed } from "./http.ts"

const api = <A>(f: (api: TutorTuiApi["Service"]) => A) => Effect.map(TutorTuiApi, f)

export class GetMe extends Query.Service<GetMe>()("tutor/tui/GetMe", {
  success: Me,
  error: ApiFailed,
  staleTime: "30 seconds"
}) {
  static readonly layer = this.toLayer(
    api(
      ({ me }) =>
        () =>
          me
    )
  )
}

export class GetAgents extends Query.Service<GetAgents>()("tutor/tui/GetAgents", {
  success: Agents,
  error: ApiFailed,
  staleTime: "5 seconds"
}) {
  static readonly layer = this.toLayer(
    api(
      ({ agents }) =>
        () =>
          agents
    )
  )
}

export class ListCourses extends Query.Service<ListCourses>()("tutor/tui/ListCourses", {
  success: CourseList,
  error: ApiFailed,
  staleTime: "10 seconds"
}) {
  static readonly layer = this.toLayer(
    api(
      ({ courses }) =>
        () =>
          courses
    )
  )
}

export class GetDueReviews extends Query.Service<GetDueReviews>()("tutor/tui/GetDueReviews", {
  success: DueReviews,
  error: ApiFailed,
  staleTime: "10 seconds"
}) {
  static readonly layer = this.toLayer(
    api(
      ({ due }) =>
        () =>
          due
    )
  )
}

export class GetCourse extends Query.Service<GetCourse>()("tutor/tui/GetCourse", {
  args: { courseId: CourseId },
  success: CourseView,
  error: ApiFailed,
  staleTime: "10 seconds"
}) {
  static readonly layer = this.toLayer(
    api(
      ({ course }) =>
        ({ courseId }) =>
          course(courseId)
    )
  )
}

/** One skill's checks and level changes, newest first. */
export class GetSkillHistory extends Query.Service<GetSkillHistory>()("tutor/tui/GetSkillHistory", {
  args: { courseId: CourseId, skillId: SkillId },
  success: SkillHistory,
  error: ApiFailed,
  staleTime: "10 seconds"
}) {
  static readonly layer = this.toLayer(api(({ skillHistory }) => skillHistory))
}

/** Everything the learner and their agents did. One read covers every course. */
export class GetHistory extends Query.Service<GetHistory>()("tutor/tui/GetHistory", {
  success: Schema.Array(EventRecord),
  error: ApiFailed,
  staleTime: "30 seconds"
}) {
  static readonly layer = this.toLayer(
    api(
      ({ events }) =>
        () =>
          events
    )
  )
}

/** Public courses whose title or description has every word of the query. */
export class BrowseCatalogue extends Query.Service<BrowseCatalogue>()("tutor/tui/BrowseCatalogue", {
  args: { query: Schema.String },
  success: Schema.Struct({ courses: Schema.Array(CatalogueEntry) }),
  error: ApiFailed,
  staleTime: "1 minute"
}) {
  static readonly layer = this.toLayer(
    api(
      ({ browse }) =>
        ({ query }) =>
          browse(query.trim())
    )
  )
}

export class GetSharedCourse extends Query.Service<GetSharedCourse>()("tutor/tui/GetSharedCourse", {
  args: { courseId: CourseId },
  success: CatalogueEntry,
  error: ApiFailed,
  staleTime: "1 minute"
}) {
  static readonly layer = this.toLayer(
    api(
      ({ sharedCourse }) =>
        ({ courseId }) =>
          sharedCourse(courseId)
    )
  )
}

/** The texts a course is taught from. */
export class ListSources extends Query.Service<ListSources>()("tutor/tui/ListSources", {
  args: { courseId: CourseId },
  success: Schema.Array(SourceView),
  error: ApiFailed,
  staleTime: "1 minute"
}) {
  static readonly layer = this.toLayer(
    api(
      ({ sources }) =>
        ({ courseId }) =>
          sources(courseId)
    )
  )
}

/** A passage of a text. The texts never change, so it's read once. */
export class ReadPassage extends Query.Service<ReadPassage>()("tutor/tui/ReadPassage", {
  args: { courseId: CourseId, sourceId: Schema.String, ref: Schema.String },
  success: PassageView,
  error: ApiFailed,
  staleTime: "1 hour"
}) {
  static readonly layer = this.toLayer(api(({ passage }) => passage))
}

/** Passages of a course's texts by their words or their meaning, the closest first. */
export class SearchTexts extends Query.Service<SearchTexts>()("tutor/tui/SearchTexts", {
  args: { courseId: CourseId, query: Schema.String },
  success: FoundPassages,
  error: ApiFailed,
  staleTime: "10 minutes"
}) {
  static readonly layer = this.toLayer(api(({ searchTexts }) => searchTexts))
}

export const QueriesLive = Layer.mergeAll(
  GetMe.layer,
  GetAgents.layer,
  ListCourses.layer,
  GetDueReviews.layer,
  GetCourse.layer,
  GetSkillHistory.layer,
  GetHistory.layer,
  BrowseCatalogue.layer,
  GetSharedCourse.layer,
  ListSources.layer,
  ReadPassage.layer,
  SearchTexts.layer
)
