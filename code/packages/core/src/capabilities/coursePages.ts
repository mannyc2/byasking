/** What only our apps' pages read of a course, beside the tools an agent has: its page, its texts, and one text whole. */
import { Effect, Layer, Option, Schema } from "effect"
import { defineContract } from "@tutor/capability"
import { CourseId, CourseVersion } from "@tutor/domain"
import { Declared } from "../declared.ts"
import * as Corpus from "../ports/CorpusSearch.ts"
import { CourseStore } from "../ports/CourseStore.ts"
import { DATA_NOTE, Instant } from "../views.ts"
import { findCourse, Refused, SharedCourse, withCatalogue } from "./catalogue.ts"
import { CurrentReader, openFor, type Reader } from "./courseReader.ts"

const OfCourse = Schema.Struct({ courseId: CourseId })
export const SourceList = Schema.Struct({ sources: Schema.Array(Corpus.SourceView) })
export type SourceList = typeof SourceList.Type

/** A course's page in the catalogue: the course, its texts, and every version that was shared, newest first. */
export const CourseDetails = Schema.Struct({
  course: SharedCourse,
  ...SourceList.fields,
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

/** For the course's page, so it is no MCP tool. */
export const getSharedCourse = defineContract("get_shared_course", {
  description: `A course in the catalogue, with its texts and every version that was shared. ${DATA_NOTE}`,
  scope: "tutor:read",
  input: OfCourse,
  output: CourseDetails,
  errors: [Declared.UnknownCourse],
  annotations: { title: "Read a shared course", readOnly: true, idempotent: true },
  dependencies: [CurrentReader],
  http: { method: "GET", path: "/api/catalogue/:courseId" }
})

export const listSources = defineContract("list_sources", {
  description: `The texts of a course. ${DATA_NOTE}`,
  scope: "tutor:read",
  input: OfCourse,
  output: SourceList,
  errors: [Declared.UnknownCourse],
  annotations: { title: "List a course's texts", readOnly: true, idempotent: true },
  dependencies: [CurrentReader],
  http: { method: "GET", path: "/api/courses/:courseId/sources" }
})

/** A text from its first unit to its last. */
export const WholeSource = Schema.Struct({ source: Corpus.SourceView, units: Schema.Array(Corpus.PassageUnit) })
export type WholeSource = typeof WholeSource.Type

/** For the reader's page. An agent reads by passage, since a whole book is too much for one answer. */
export const readSource = defineContract("read_source", {
  description: `One text of a course, whole. ${DATA_NOTE}`,
  scope: "tutor:read",
  input: Schema.Struct({ courseId: CourseId, sourceId: Corpus.SourceId }),
  output: WholeSource,
  errors: [Declared.UnknownCourse, Refused.UnknownSource],
  annotations: { title: "Read a text", readOnly: true, idempotent: true },
  dependencies: [CurrentReader],
  http: { method: "GET", path: "/api/courses/:courseId/sources/:sourceId" }
})

/** The texts of a course this reader may see. */
const sourcesFor = Effect.fn("sourcesFor")(function* (reader: Reader, courseId: CourseId) {
  const course = yield* openFor(reader, courseId)
  return Option.isNone(course) ? [] : yield* CourseStore.use((store) => store.listSources(course.value))
})

const detailsFor = Effect.fn("detailsFor")(function* (reader: Reader, asked: CourseId) {
  const viewer = reader?.learnerId ?? null
  const store = yield* CourseStore
  const course = yield* findCourse(viewer, asked)
  const seen = { courseId: course.courseId, viewer }
  const [sources, versions] = yield* Effect.all([store.listSources(seen), store.listCourseVersions(seen)], {
    concurrency: 2
  })
  return { course, sources, versions }
})

const wholeFor = Effect.fn("wholeFor")(function* (
  reader: Reader,
  { courseId, sourceId }: typeof readSource.spec.input.Type
) {
  const course = yield* openFor(reader, courseId)
  if (Option.isNone(course)) return yield* new Corpus.UnknownSource({ sourceId })
  return yield* CourseStore.use((store) => store.readSource({ ...course.value, sourceId }))
})

export const CoursePages = Layer.mergeAll(
  getSharedCourse.layer(
    withCatalogue(({ courseId }) => CurrentReader.use(({ reader }) => detailsFor(reader, courseId)))
  ),
  listSources.layer(
    withCatalogue(({ courseId }) =>
      CurrentReader.use(({ reader }) => Effect.map(sourcesFor(reader, courseId), (sources) => ({ sources })))
    )
  ),
  readSource.layer(withCatalogue((input) => CurrentReader.use(({ reader }) => wholeFor(reader, input))))
)
