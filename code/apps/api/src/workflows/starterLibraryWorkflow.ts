import { Cause, Console, DateTime, Effect } from "effect"
import { Digest } from "effect/crypto"
import { CorpusSearch } from "@tutor/core/ports/CorpusSearch"
import { CourseStore } from "@tutor/core/ports/CourseStore"
import { seedStarterCatalogue } from "@tutor/course/seeds/catalogueSeed"
import { STARTER_LIBRARY, type StarterCourse } from "@tutor/course/seeds/library/index"
import { FailureCounter, failureLine } from "../errorReporter.ts"
import { type StepOptions, WorkflowSteps } from "./steps.ts"

/** What one run did, course by course. `unchanged`: the course was there already, as the library has it. */
export interface LibraryReport {
  readonly courses: ReadonlyArray<{ readonly courseId: string; readonly version: number; readonly unchanged: boolean }>
}

const PUBLISH: StepOptions = {
  retries: { limit: 3, delay: "30 seconds", backoff: "exponential" },
  timeout: "5 minutes"
}

/**
 * Publishes the starter library to the shared catalogue, one durable step for each course, so a new site has courses
 * to begin with. The seed finds what is there already, so running it again changes nothing, and a course the library
 * has changed gets one new version.
 */
export const starterLibraryWorkflow = Effect.fn("starterLibraryWorkflow")(function* (
  library: ReadonlyArray<StarterCourse> = STARTER_LIBRARY
) {
  const steps = yield* WorkflowSteps
  const store = yield* CourseStore
  const search = yield* CorpusSearch
  const courses = yield* Effect.forEach(library, (course) =>
    steps.run(
      `publish ${course.courseId}`,
      Effect.map(seedStarterCatalogue(store, search, { library: [course] }), ({ courses: [seeded], unchanged }) => ({
        courseId: course.courseId,
        version: seeded?.version ?? 0,
        unchanged
      })),
      PUBLISH
    )
  )
  return { courses } satisfies LibraryReport
})

const utf8 = new TextEncoder()

/** The whole library as bytes, so a change to any word of it changes the digest. */
const bytesOf = (library: ReadonlyArray<StarterCourse>) => utf8.encode(JSON.stringify(library))

/**
 * One instance for each library and day. The hourly cron asks for it every time and Cloudflare makes it once, so a
 * deploy with a changed library publishes it within the hour, and a run that failed is tried again the next day.
 */
export const libraryInstanceId = Effect.fnUntraced(function* (
  scheduledTime: number,
  library: ReadonlyArray<StarterCourse> = STARTER_LIBRARY
) {
  const digest = yield* (yield* Digest.Digest).digestHex(Digest.sha256, bytesOf(library))
  return `starter-library-${digest.slice(0, 16)}-${DateTime.formatIsoDateUtc(DateTime.makeUnsafe(scheduledTime))}`
})

/** Cloudflare refuses a second instance with an id it has. */
const isThereAlready = (cause: Cause.Cause<unknown>) => /already[ _.-]?exists/iu.test(Cause.pretty(cause))

/** Starts this hour's instance. One that is there already is what every later hour of the day finds. */
export const startLibrary = Effect.fnUntraced(function* (
  scheduledTime: number,
  create: (id: string) => Effect.Effect<void>
) {
  yield* create(yield* libraryInstanceId(scheduledTime)).pipe(
    Effect.catchCause((cause) =>
      isThereAlready(cause)
        ? Effect.void
        : Effect.gen(function* () {
            const log = yield* Console.Console
            const counter = yield* FailureCounter
            const kind = "library_workflow"
            log.error(failureLine({ kind, message: "The starter library didn't start", cause: Cause.pretty(cause) }))
            counter.writeDataPoint({ indexes: [kind], blobs: [kind], doubles: [1] })
          })
    )
  )
})
