import { Effect, Layer, Option, Predicate, Schema } from "effect"
import { HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"
import { CourseId, CourseVersion, TextRejected } from "@tutor/domain"
import { rejected } from "@tutor/core"
import {
  browseCourses,
  copyCourse,
  findCourse,
  getCourseCounts,
  publishCourse,
  Refused,
  reportCourse,
  SharedCourse,
  withCatalogue
} from "@tutor/core/capabilities/catalogue"
import {
  CorpusCapabilities,
  getPassage,
  listSources,
  passageFor,
  type Reader,
  searchCorpus,
  searchFor
} from "@tutor/core/capabilities/corpus"
import { Declared } from "@tutor/core/declared"
import { SourceView } from "@tutor/core/ports/CorpusSearch"
import { CourseStore } from "@tutor/core/ports/CourseStore"
import { Instant } from "@tutor/core/views"
import { learnerPorts } from "@tutor/learner-store"
import { DirectoryMiddleware } from "../auth/d1Session.ts"
import { isCrossSite, WebAuthMiddleware, webPrincipal } from "../auth/middleware.ts"
import { Learners, WebAccounts } from "../services.ts"

const Sources = Schema.Struct({ sources: Schema.Array(SourceView) })

/** A course's page in the catalogue: the course, its texts, and every version that was shared, newest first. */
export const CourseDetails = Schema.Struct({
  course: SharedCourse,
  ...Sources.fields,
  versions: Schema.Array(
    Schema.Struct({
      version: CourseVersion,
      title: Schema.String,
      summary: Schema.String,
      publishedAt: Schema.NullOr(Instant)
    })
  )
})

const noStore = { "cache-control": "no-store" }

const fieldsOf = (body: unknown): Readonly<Record<PropertyKey, unknown>> => (Predicate.isObject(body) ? body : {})

const refusals = [...Object.values(Declared), ...Object.values(Refused)]
const Refusal = Schema.Union(refusals)
const encodeRefusal = Schema.encodeEffect(Schema.toCodecJson(Refusal))

/** The status a refusal is declared with: `HttpApiSchema.status` leaves it on the schema, or on its key for a class. */
const statusOf = (refusal: typeof Refusal.Type): number => {
  const schema = refusals.find((one) => Schema.is(one)(refusal))
  if (schema === undefined) return 500
  const status = Schema.resolveAnnotations(schema)?.httpApiStatus ?? Schema.resolveAnnotationsKey(schema)?.httpApiStatus
  return typeof status === "number" ? status : 500
}

/** A refusal as the typed API sends one, with its message beside it. */
const refuse = (refusal: typeof Refusal.Type) =>
  Effect.map(Effect.orDie(encodeRefusal(refusal)), (body) =>
    HttpServerResponse.jsonUnsafe(
      { ...fieldsOf(body), message: refusal.message },
      { status: statusOf(refusal), headers: noStore }
    )
  )

/** Answers with `output`, or with why not. A request that doesn't decode is 422, and names the field. */
const answer = <O extends Schema.Codec<unknown, unknown>, R>(
  output: O,
  run: Effect.Effect<O["Type"], typeof Refusal.Type | Schema.SchemaError, R>
) => {
  const encode = HttpServerResponse.schemaJson(Schema.toCodecJson(output))
  return run.pipe(
    Effect.catchTag("SchemaError", (error) => Effect.fail(rejected(error))),
    Effect.flatMap((value) => Effect.orDie(encode(value, { headers: noStore }))),
    Effect.catch(refuse)
  )
}

/** A contract's input from the address: its path, and its query with `q` for `query`. */
const fromAddress = <A, I>(input: Schema.Codec<A, I>) => {
  const decode = Schema.decodeUnknownEffect(Schema.toCodecStringTree(input))
  return Effect.gen(function* () {
    const { q, ...search } = yield* HttpServerRequest.ParsedSearchParams
    return yield* decode({ ...search, ...(q !== undefined && { query: q }), ...(yield* HttpRouter.params) })
  })
}

/** A contract's input from a JSON body, except for the course, which the path names. */
const fromBody = <A, I>(input: Schema.Codec<A, I>) => {
  const decode = Schema.decodeUnknownEffect(Schema.toCodecJson(input))
  return Effect.gen(function* () {
    const body = yield* Effect.mapError(
      Effect.flatMap(HttpServerRequest.HttpServerRequest, (request) => request.json),
      () => new TextRejected({ field: "The request", reason: "its body isn't JSON" })
    )
    return yield* decode({ ...fieldsOf(body), ...(yield* HttpRouter.params) })
  })
}

const OfCourse = Schema.Struct({ courseId: CourseId })

const details = Effect.fnUntraced(function* (reader: Reader, asked: CourseId) {
  const viewer = reader?.learnerId ?? null
  const store = yield* CourseStore
  const course = yield* findCourse(viewer, asked)
  const seen = { courseId: course.courseId, viewer }
  const [sources, versions] = yield* Effect.all([store.listSources(seen), store.listCourseVersions(seen)])
  return { course, sources, versions }
})

/**
 * What anyone with the link may read. Someone signed in also reads their own courses; a call from another site counts as
 * a visitor's, whoever's cookie it carries.
 */
const Reads = Layer.unwrap(
  Effect.gen(function* () {
    const accounts = yield* WebAccounts
    const learners = yield* Learners
    const reader = Effect.gen(function* () {
      const crossSite = isCrossSite(yield* HttpServerRequest.HttpServerRequest)
      const user = crossSite ? Option.none() : yield* accounts.currentUser
      if (Option.isNone(user)) return null
      const principal = yield* webPrincipal(user.value)
      const { store: courses } = learnerPorts(learners.object(principal), principal)
      return { learnerId: principal.learnerId, courses }
    })
    const browse = yield* browseCourses.service
    const detailsOf = yield* withCatalogue(({ courseId }: typeof OfCourse.Type) =>
      Effect.flatMap(reader, (who) => details(who, courseId))
    )
    const sourcesOf = yield* withCatalogue(({ courseId }: typeof OfCourse.Type) =>
      Effect.flatMap(reader, (who) => listSources(who, courseId))
    )
    const passageOf = yield* withCatalogue((input: typeof getPassage.spec.input.Type) =>
      Effect.flatMap(reader, (who) => passageFor(who, input))
    )
    const search = yield* withCatalogue((input: typeof searchCorpus.spec.input.Type) =>
      Effect.flatMap(reader, (who) => searchFor(who, input))
    )
    return HttpRouter.addAll([
      HttpRouter.route(
        "GET",
        "/api/catalogue",
        answer(browseCourses.spec.output, Effect.flatMap(fromAddress(browseCourses.spec.input), browse))
      ),
      HttpRouter.route(
        "GET",
        "/api/catalogue/:courseId",
        answer(CourseDetails, Effect.flatMap(fromAddress(OfCourse), detailsOf))
      ),
      HttpRouter.route(
        "GET",
        "/api/courses/:courseId/sources",
        answer(
          Sources,
          Effect.map(Effect.flatMap(fromAddress(OfCourse), sourcesOf), (sources) => ({ sources }))
        )
      ),
      HttpRouter.route(
        "GET",
        "/api/courses/:courseId/sources/:sourceId/passage",
        answer(getPassage.spec.output, Effect.flatMap(fromAddress(getPassage.spec.input), passageOf))
      ),
      HttpRouter.route(
        "GET",
        "/api/courses/:courseId/corpus/search",
        answer(searchCorpus.spec.output, Effect.flatMap(fromAddress(searchCorpus.spec.input), search))
      )
    ])
  })
).pipe(Layer.provide(DirectoryMiddleware.layer))

/** What takes someone signed in, on our own pages: the middleware answers 401 or 403 before any of these run. */
const Guarded = Layer.unwrap(
  Effect.gen(function* () {
    const copy = yield* copyCourse.service
    const publish = yield* publishCourse.service
    const count = yield* getCourseCounts.service
    const report = yield* reportCourse.service
    return HttpRouter.addAll([
      HttpRouter.route(
        "POST",
        "/api/catalogue/:courseId/copy",
        answer(copyCourse.spec.output, Effect.flatMap(fromBody(copyCourse.spec.input), copy))
      ),
      HttpRouter.route(
        "POST",
        "/api/catalogue/:courseId/publish",
        answer(publishCourse.spec.output, Effect.flatMap(fromBody(publishCourse.spec.input), publish))
      ),
      HttpRouter.route(
        "GET",
        "/api/catalogue/:courseId/counts",
        answer(getCourseCounts.spec.output, Effect.flatMap(fromAddress(getCourseCounts.spec.input), count))
      ),
      HttpRouter.route(
        "POST",
        "/api/catalogue/:courseId/report",
        answer(reportCourse.spec.output, Effect.flatMap(fromBody(reportCourse.spec.input), report))
      )
    ])
  })
).pipe(Layer.provide(WebAuthMiddleware.layer))

/**
 * The shared catalogue and the courses' texts, for the web app. Each call takes its contract's input and gives its output
 * and refusals, so it answers as the MCP tool of the same name does. It needs `CourseStore`, `CorpusSearch` and a `Digest`.
 */
export const CourseRoutes = Layer.mergeAll(Reads, Guarded).pipe(Layer.provide(CorpusCapabilities))
