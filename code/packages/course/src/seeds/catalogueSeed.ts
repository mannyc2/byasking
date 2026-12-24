import { Effect, Layer, Schema } from "effect"
import { type CourseId, type CourseVersion, LearnerId, Refusal } from "@tutor/domain"
import { storedText } from "@tutor/core/corpus/markings"
import { CorpusSearch, type SourceId } from "@tutor/core/ports/CorpusSearch"
import { CourseStore } from "@tutor/core/ports/CourseStore"
import { BeatCheck } from "../beatCheck.ts"
import { chunksOf } from "../db/chunks.ts"
import { type RefUnit, splitSource } from "../splitters.ts"
import { saveCheckedBeat } from "../studio/savedBeats.ts"
import { STARTER_LIBRARY } from "./library/index.ts"
import type { StarterCourse, StarterSource } from "./library/types.ts"

/** Who owns the starter library: no person, so no one's name is on what learners copy. */
export const LIBRARY_OWNER = LearnerId.make("lrn_starter_library")

/** A starter course that didn't hold up, and everything wrong with it, before any of it was published. */
export class StarterRejected extends Refusal<StarterRejected, { readonly brand: unique symbol }>()(
  "StarterRejected",
  { courseId: Schema.String, problems: Schema.Array(Schema.String) },
  ({ courseId, problems }) => `The starter course ${courseId} wasn't published: ${problems.join(" ")}`
) {}

export interface SeededCourse {
  readonly courseId: CourseId
  readonly version: CourseVersion
  readonly sources: ReadonlyArray<{ readonly title: string; readonly reused: boolean; readonly indexed: boolean }>
  readonly beatsAdded: number
}

export interface SeedReport {
  readonly courses: ReadonlyArray<SeededCourse>
  /** Nothing was stored or published that wasn't there already: the seed had run before. */
  readonly unchanged: boolean
}

/** A few of a text's own words, to ask the index whether it has the text. */
const probeOf = (text: string): string =>
  text
    .split(/\s+/u)
    .filter((word) => /\p{L}{4,}/u.test(word))
    .slice(0, 8)
    .join(" ")

/**
 * Publishes the starter library: each course with its texts taken in and indexed, and its beats checked against its
 * texts and saved, then a public version. Run it again and nothing is duplicated: the same course, source, beat and
 * version are found and kept, and a course whose library entry changed gets one new version.
 */
export const seedStarterCatalogue = (
  store: CourseStore["Service"],
  search: CorpusSearch["Service"],
  { library = STARTER_LIBRARY }: { readonly library?: ReadonlyArray<StarterCourse> } = {}
): Effect.Effect<SeedReport, StarterRejected> => {
  const owner = LIBRARY_OWNER

  /** Indexes a text here if the index doesn't have it: the store may have had the text already. */
  const indexIfMissing = Effect.fnUntraced(function* (
    courseId: CourseId,
    sourceId: SourceId,
    units: ReadonlyArray<RefUnit>
  ) {
    const probe = probeOf(units[0]?.text ?? "")
    const hits = probe === "" ? [] : yield* search.search({ courseId, query: probe, limit: 3, sourceIds: [sourceId] })
    if (hits.length > 0) return false
    yield* search.indexChunks(
      sourceId,
      chunksOf(units).map((chunk) => ({ ...chunk, courseId }))
    )
    return true
  })

  const seedOne = Effect.fnUntraced(function* (course: StarterCourse) {
    const { courseId, description, skills, summary, title } = course
    const refused = (error: { readonly message: string }) =>
      new StarterRejected({ courseId, problems: [error.message] })

    const takeIn = Effect.fnUntraced(function* ({ format, text: written, ...about }: StarterSource) {
      const { problems, referenceScheme, text } = storedText(format, written)
      if (problems.length > 0) return yield* new StarterRejected({ courseId, problems })
      const { reused, source } = yield* store
        .addSource({ ...about, courseId, owner, referenceScheme, text, includeOriginal: false, originalText: null })
        .pipe(Effect.mapError(refused))
      const indexed = yield* indexIfMissing(courseId, source.sourceId, splitSource(referenceScheme, text))
      return { title: about.title, reused, indexed }
    })

    yield* store.createSharedCourse({ courseId, owner, title, description, skills }).pipe(Effect.mapError(refused))
    const sources = yield* Effect.forEach(course.sources, takeIn, { concurrency: 1 })
    const saved = yield* Effect.forEach(
      course.beats,
      (beat) =>
        saveCheckedBeat({ courseId, owner, beat }).pipe(
          Effect.mapError(
            (error) => new StarterRejected({ courseId, problems: [`Beat "${beat.title}": ${error.message}`] })
          )
        ),
      { concurrency: 1 }
    )
    const before = yield* store.listCourseVersions({ courseId, viewer: owner }).pipe(Effect.mapError(refused))
    const { version } = yield* store
      .publishCourse({
        courseId,
        owner,
        visibility: "public",
        rightsConfirmed: true,
        title,
        description,
        skills,
        summary
      })
      .pipe(Effect.mapError(refused))
    const beatsAdded = saved.filter(({ added }) => added).length
    // The versions listed are only the shared ones, so a first publish or a new version shows as a different latest.
    const changed =
      version !== before[0]?.version || beatsAdded > 0 || sources.some(({ indexed: fresh, reused }) => fresh || !reused)
    const seeded: SeededCourse = { courseId, version, sources, beatsAdded }
    return { seeded, changed }
  })

  return Effect.forEach(library, seedOne, { concurrency: 1 }).pipe(
    Effect.map((all) => ({
      courses: all.map(({ seeded }) => seeded),
      unchanged: all.every(({ changed }) => !changed)
    })),
    // @effect-diagnostics-next-line strictEffectProvide:off -- the seed is its own entry point: it builds its services once, around the whole run
    Effect.provide(BeatCheck.layer.pipe(Layer.provideMerge(Layer.succeed(CourseStore, store))))
  )
}
