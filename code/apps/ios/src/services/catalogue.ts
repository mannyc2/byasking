import { CourseId, Name, SkillId } from "@tutor/domain"
import { Effect, Layer, Schema } from "effect"
import { HttpClient } from "effect/http"
import { Command, Query } from "effect/ui"
import { ApiClient, ApiFailed, asApiFailed, get, jsonCall, send } from "./api.ts"
import { newEventId } from "./ids.ts"
import { GetDueReviews, ListCourses } from "./queries.ts"

/**
 * The shared catalogue, as Wave 3's course lane serves it: `browse_courses` at `GET /api/catalogue`, one course at
 * `GET /api/catalogue/:courseId`, and `copy_course` at `POST /api/catalogue/:courseId/copy`. Until those are on the
 * server they answer 404, and the page lists the learner's own courses instead.
 */
export const CatalogueEntry = Schema.Struct({
  courseId: CourseId,
  title: Schema.String,
  description: Schema.String,
  skills: Schema.Int,
  sources: Schema.Int
})
export type CatalogueEntry = typeof CatalogueEntry.Type

export const CataloguePage = Schema.Struct({ courses: Schema.Array(CatalogueEntry) })

const Copied = Schema.Struct({ courseId: CourseId })

/** Public courses whose title or description has every word of the query. */
export class BrowseCatalogue extends Query.Service<BrowseCatalogue>()("tutor/ios/BrowseCatalogue", {
  args: { query: Schema.String },
  success: CataloguePage,
  error: ApiFailed,
  staleTime: "1 minute"
}) {
  static readonly layer = this.toLayer(
    Effect.map(HttpClient.HttpClient, (http) => ({ query }) => {
      const words = query.trim()
      const path = words === "" ? "/api/catalogue" : `/api/catalogue?q=${encodeURIComponent(words)}`
      return jsonCall(CataloguePage, get(path)).pipe(Effect.provideService(HttpClient.HttpClient, http))
    })
  )
}

/** One shared course, for the page that offers to start it. */
export class GetSharedCourse extends Query.Service<GetSharedCourse>()("tutor/ios/GetSharedCourse", {
  args: { courseId: CourseId },
  success: CatalogueEntry,
  error: ApiFailed,
  staleTime: "1 minute"
}) {
  static readonly layer = this.toLayer(
    Effect.map(
      HttpClient.HttpClient,
      (http) =>
        ({ courseId }) =>
          jsonCall(CatalogueEntry, get(`/api/catalogue/${encodeURIComponent(courseId)}`)).pipe(
            Effect.provideService(HttpClient.HttpClient, http)
          )
    )
  )
}

/** A course id from the words of a goal: "Plato's Meno" becomes `platos-meno-3f9a`. */
export const courseIdFor = (goal: string, suffix: string) => {
  const words = goal
    .toLowerCase()
    .normalize("NFKD")
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48)
  return [words === "" ? "course" : words, suffix].join("-")
}

/** The most a course's title holds. */
const TITLE = 120

/**
 * A course of the learner's own, from what they want to learn. It starts as one skill named for the goal: the tutor
 * maps out the rest in the first session.
 */
export class StartOwnCourse extends Command.Service<StartOwnCourse>()("tutor/ios/StartOwnCourse", {
  args: { goal: Schema.String },
  success: Schema.Struct({ courseId: CourseId }),
  error: ApiFailed,
  mode: "queue",
  invalidates: () => [ListCourses, GetDueReviews]
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* ApiClient
      return ({ goal }) =>
        Effect.gen(function* () {
          const eventId = yield* newEventId
          const title = goal.trim().slice(0, TITLE)
          const courseId = CourseId.make(courseIdFor(title, eventId.slice(0, 4)))
          const skills = [{ id: SkillId.make("start"), name: Name.make(title), prerequisites: [] }]
          yield* client.write.create_course({ payload: { eventId, courseId, title: Name.make(title), skills } })
          return { courseId }
        }).pipe(asApiFailed)
    })
  ).pipe(Layer.provide(ApiClient.layer))
}

/** Starts a shared course: the learner gets its skill map as it is now. */
export class CopyCourse extends Command.Service<CopyCourse>()("tutor/ios/CopyCourse", {
  args: { courseId: CourseId },
  success: Copied,
  error: ApiFailed,
  mode: "queue",
  invalidates: () => [ListCourses, GetDueReviews]
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const http = yield* HttpClient.HttpClient
      return ({ courseId }) =>
        Effect.flatMap(newEventId, (eventId) =>
          jsonCall(Copied, send("POST", `/api/catalogue/${encodeURIComponent(courseId)}/copy`, { eventId }))
        ).pipe(Effect.provideService(HttpClient.HttpClient, http))
    })
  )
}

export const CatalogueLive = Layer.mergeAll(
  BrowseCatalogue.layer,
  GetSharedCourse.layer,
  StartOwnCourse.layer,
  CopyCourse.layer
)
