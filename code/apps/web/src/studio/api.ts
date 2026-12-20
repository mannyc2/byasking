/**
 * The studio's calls to the API Worker. Each answer is decoded with the contract's own Schema from `@tutor/core`, and
 * a call that fails says only its status, which the panels turn into words. Two routes have an older address the
 * server answers today (`/api/catalogue/:id/publish` and `/counts`), which a 404 on the new one falls back to.
 */
import { CourseId, CourseVersion } from "@tutor/domain"
import { OwnerCounts, SharedCourse, type Visibility } from "@tutor/core/capabilities/catalogue"
import { CourseList } from "@tutor/core/capabilities/courses"
import { SavedBeat } from "@tutor/core/capabilities/corpus"
import { type EditSkillMap, SkillMapView } from "@tutor/core/capabilities/skillMap"
import { type ReferenceScheme, SourceView } from "@tutor/core/ports/CorpusSearch"
import { CourseView, Instant } from "@tutor/core/views"
import { Context, Effect, Layer, Schema } from "effect"
import { HttpClient, HttpClientResponse } from "effect/http"
import { ApiFailed, asApiFailed } from "../services/apiClient.ts"
import { get, jsonCall, send } from "../services/http.ts"

/** A course's page in the catalogue, as `GET /api/catalogue/:courseId` answers: its texts and every shared version. */
export const CourseDetails = Schema.Struct({
  course: SharedCourse,
  sources: Schema.Array(SourceView),
  versions: Schema.Array(
    Schema.Struct({
      version: CourseVersion,
      title: Schema.String,
      summary: Schema.String,
      publishedAt: Schema.NullOr(Instant)
    })
  )
})
export type CourseDetails = typeof CourseDetails.Type

export const Sources = Schema.Struct({ sources: Schema.Array(SourceView) })
export const SourceAdded = Schema.Struct({ source: SourceView, reused: Schema.Boolean })
export const SavedBeats = Schema.Struct({ beats: Schema.Array(SavedBeat) })

/** One thing a citation check found, as `BeatCheck` in `@tutor/course` says it. */
export const CitationProblem = Schema.Struct({
  kind: Schema.Literals(["malformed", "unknown-work", "unknown-passage", "misquoted"]),
  written: Schema.String,
  message: Schema.String
})
export type CitationProblem = typeof CitationProblem.Type

/** What the server's citation check answers: the passages cited, or why not. */
export const CitationAnswer = Schema.TaggedUnion({
  Passed: { refs: Schema.Array(Schema.String) },
  Refused: { problems: Schema.Array(CitationProblem) }
})
export type CitationAnswer = typeof CitationAnswer.Type

const Passed = Schema.Struct({ refs: Schema.Array(Schema.String) })
const Refused = Schema.Struct({ problems: Schema.Array(CitationProblem) })

/** A text as `add_source` takes it, without the course, which the address names. */
export interface NewSource {
  readonly title: string
  readonly licence: string
  readonly edition: string
  readonly translator: string
  readonly referenceScheme: ReferenceScheme
  readonly text: string
}

export interface PublishTerms {
  readonly visibility: Visibility
  readonly rightsConfirmed: boolean
  readonly summary: string
}

/** Everything the studio reads and writes, on the page's own origin. */
export class StudioApi extends Context.Service<
  StudioApi,
  {
    readonly listCourses: Effect.Effect<CourseList, ApiFailed>
    readonly getCourse: (courseId: CourseId) => Effect.Effect<CourseView, ApiFailed>
    readonly editSkillMap: (input: EditSkillMap) => Effect.Effect<SkillMapView, ApiFailed>
    readonly listSources: (courseId: CourseId) => Effect.Effect<typeof Sources.Type, ApiFailed>
    readonly addSource: (courseId: CourseId, source: NewSource) => Effect.Effect<typeof SourceAdded.Type, ApiFailed>
    readonly publish: (courseId: CourseId, terms: PublishTerms) => Effect.Effect<SharedCourse, ApiFailed>
    readonly counts: (courseId: CourseId) => Effect.Effect<OwnerCounts, ApiFailed>
    readonly details: (courseId: CourseId) => Effect.Effect<CourseDetails, ApiFailed>
    readonly beats: (courseId: CourseId) => Effect.Effect<typeof SavedBeats.Type, ApiFailed>
    readonly checkCitation: (courseId: CourseId, text: string) => Effect.Effect<CitationAnswer, ApiFailed>
  }
>()("@tutor/web/studio/api/StudioApi") {
  static readonly layer = Layer.effect(
    StudioApi,
    Effect.map(HttpClient.HttpClient, (http) => {
      const at = (courseId: CourseId, rest = "") => `/api/courses/${encodeURIComponent(courseId)}${rest}`
      const listed = (courseId: CourseId, rest: string) => `/api/catalogue/${encodeURIComponent(courseId)}${rest}`
      const run = <A, E>(call: Effect.Effect<A, E, HttpClient.HttpClient>) =>
        Effect.provideService(call, HttpClient.HttpClient, http)
      return StudioApi.of({
        listCourses: run(jsonCall(CourseList, get("/api/courses"))),
        getCourse: (courseId) => run(jsonCall(CourseView, get(at(courseId)))),
        editSkillMap: (input) => run(jsonCall(SkillMapView, send("POST", at(input.courseId, "/skills"), input))),
        listSources: (courseId) => run(jsonCall(Sources, get(at(courseId, "/sources")))),
        addSource: (courseId, { edition, translator, ...source }) => {
          const body = { ...source, ...given({ edition, translator }), courseId }
          return run(jsonCall(SourceAdded, send("POST", at(courseId, "/sources"), body)))
        },
        publish: (courseId, { summary, ...terms }) => {
          const body = { ...terms, ...given({ summary }), courseId }
          return run(
            orOlder(
              jsonCall(SharedCourse, send("POST", at(courseId, "/publish"), body)),
              jsonCall(SharedCourse, send("POST", listed(courseId, "/publish"), body))
            )
          )
        },
        counts: (courseId) =>
          run(
            orOlder(
              jsonCall(OwnerCounts, get(at(courseId, "/counts"))),
              jsonCall(OwnerCounts, get(listed(courseId, "/counts")))
            )
          ),
        details: (courseId) => run(jsonCall(CourseDetails, get(listed(courseId, "")))),
        beats: (courseId) => run(jsonCall(SavedBeats, get(at(courseId, "/beats")))),
        checkCitation: (courseId, text) => run(checked(at(courseId, "/beats/check"), text))
      })
    })
  )
}

/** The optional fields that were filled in. An empty one is left out, as the contract takes no empty text. */
const given = (fields: Readonly<Record<string, string>>): Readonly<Record<string, string>> =>
  Object.fromEntries(
    Object.entries(fields).flatMap(([key, value]) => (value.trim() === "" ? [] : [[key, value.trim()]]))
  )

/** The new route, or the older one when the server doesn't have the new one yet. */
const orOlder = <A, R>(newer: Effect.Effect<A, ApiFailed, R>, older: Effect.Effect<A, ApiFailed, R>) =>
  Effect.catchIf(
    newer,
    (failed) => failed.status === 404,
    () => older
  )

/** The check answers 422 with its problems, which is an answer like any other here. */
const checked = (path: string, text: string) =>
  Effect.gen(function* () {
    const client = yield* HttpClient.HttpClient
    const response = yield* asApiFailed(client.execute(send("POST", path, { text })))
    if (response.status === 422) {
      const { problems } = yield* asApiFailed(HttpClientResponse.schemaBodyJson(Refused)(response))
      return CitationAnswer.cases.Refused.make({ problems })
    }
    if (response.status < 200 || response.status >= 300) return yield* new ApiFailed({ status: response.status })
    const { refs } = yield* asApiFailed(HttpClientResponse.schemaBodyJson(Passed)(response))
    return CitationAnswer.cases.Passed.make({ refs })
  })

/** The address a shared course opens at, which the Courses page reads to offer it. */
export const sharePath = (courseId: CourseId): string => `/courses?start=${encodeURIComponent(courseId)}`
