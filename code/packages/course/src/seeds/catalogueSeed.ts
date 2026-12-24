import { Effect, Layer, Option, Schema } from "effect"
import { Digest } from "effect/crypto"
import { type CourseId, type CourseVersion, LearnerId, Refusal } from "@tutor/domain"
import { CorpusSearch, type SourceView } from "@tutor/core/ports/CorpusSearch"
import { CourseStore } from "@tutor/core/ports/CourseStore"
import type { DiagramSource } from "@tutor/diagram/types"
import { BeatCheck } from "../beatCheck.ts"
import { chunksOf } from "../db/chunks.ts"
import { Embedder, VectorIndex } from "../embeddings/port.ts"
import { CorpusIngest } from "../ingest/pipeline.ts"
import { toStoredText } from "../ingest/splitters.ts"
import { splitSource } from "../splitters.ts"
import { SavedBeatReuse } from "../studio/savedBeats.ts"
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

/** What a diagram check says, as `checkDiagram` from `@tutor/diagram` gives it. */
export interface DiagramVerdict {
  readonly ok: boolean
  readonly problems: ReadonlyArray<{ readonly severity: string; readonly message: string }>
}

export interface SeedOptions {
  readonly library?: ReadonlyArray<StarterCourse> | undefined
  readonly owner?: LearnerId | undefined
  /**
   * Checks each drawing before its course is published: `checkDiagram` with the host's text metrics. A course with a
   * drawing that has errors is refused. Without it, drawings are left to whoever draws them.
   */
  readonly checkDiagram?: ((source: DiagramSource) => Effect.Effect<DiagramVerdict>) | undefined
  /** Puts saved beats in a vector index too, for search by meaning. */
  readonly vectors?: { readonly embedder: Embedder["Service"]; readonly index: VectorIndex["Service"] } | undefined
}

export interface SeededCourse {
  readonly courseId: CourseId
  readonly version: CourseVersion
  readonly sources: ReadonlyArray<{ readonly title: string; readonly reused: boolean; readonly indexed: boolean }>
  readonly beatsAdded: number
  readonly beatsKept: number
  readonly diagramsChecked: number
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
 * Publishes the starter library: each course with its texts taken in and indexed, its drawings checked and its beats
 * checked against its texts and saved, then a public version. Run it again and nothing is duplicated: the same course,
 * source, beat and version are found and kept, and a course whose library entry changed gets one new version.
 */
export const seedStarterCatalogue = (
  store: CourseStore["Service"],
  search: CorpusSearch["Service"],
  options: SeedOptions = {}
): Effect.Effect<SeedReport, StarterRejected> => {
  const owner = options.owner ?? LIBRARY_OWNER
  const given = Layer.mergeAll(
    Layer.succeed(CourseStore, store),
    Layer.succeed(CorpusSearch, search),
    Digest.layerWebCrypto,
    ...(options.vectors === undefined
      ? []
      : [Layer.succeed(Embedder, options.vectors.embedder), Layer.succeed(VectorIndex, options.vectors.index)])
  )
  const services = Layer.mergeAll(CorpusIngest.layer, SavedBeatReuse.layer).pipe(
    Layer.provideMerge(BeatCheck.layer),
    Layer.provideMerge(given)
  )

  /** Takes a text in, and indexes it here if the index doesn't have it: the store may have had the text already. */
  const takeIn = Effect.fnUntraced(function* (courseId: CourseId, source: StarterSource) {
    const ingest = yield* CorpusIngest
    const { format, text, ...about } = source
    const { reused, source: view } = yield* ingest.add({
      courseId,
      owner,
      ...about,
      format,
      text,
      includeOriginal: false,
      originalText: null
    })
    const indexed = yield* indexIfMissing(courseId, view, source)
    return { title: source.title, reused, indexed }
  })

  const indexIfMissing = Effect.fnUntraced(function* (
    courseId: CourseId,
    { sourceId }: SourceView,
    source: StarterSource
  ) {
    const stored = toStoredText(source.format, source.text)
    const units = splitSource(stored.referenceScheme, stored.text)
    const probe = probeOf(units[0]?.text ?? "")
    const hits = probe === "" ? [] : yield* search.search({ courseId, query: probe, limit: 3, sourceIds: [sourceId] })
    if (hits.length > 0) return false
    yield* search.indexChunks(
      sourceId,
      chunksOf(units).map((chunk) => ({ ...chunk, courseId }))
    )
    return true
  })

  const checkDrawings = Effect.fnUntraced(function* (course: StarterCourse) {
    const check = Option.fromNullishOr(options.checkDiagram)
    if (Option.isNone(check)) return 0
    const verdicts = yield* Effect.forEach(
      course.diagrams,
      ({ id, source }) =>
        Effect.map(check.value(source), ({ problems }) =>
          problems.filter(({ severity }) => severity === "error").map(({ message }) => `Diagram ${id}: ${message}`)
        ),
      { concurrency: 1 }
    )
    const problems = verdicts.flat()
    if (problems.length > 0) return yield* new StarterRejected({ courseId: course.courseId, problems })
    return course.diagrams.length
  })

  const seedOne = Effect.fnUntraced(function* (course: StarterCourse) {
    const { courseId, description, skills, summary, title } = course
    const refused = (error: { readonly message: string }) =>
      new StarterRejected({ courseId, problems: [error.message] })
    const diagramsChecked = yield* checkDrawings(course)
    yield* store.createSharedCourse({ courseId, owner, title, description, skills }).pipe(Effect.mapError(refused))
    const sources = yield* Effect.forEach(
      course.sources,
      (source) => takeIn(courseId, source).pipe(Effect.mapError(refused)),
      { concurrency: 1 }
    )
    const reuse = yield* SavedBeatReuse
    const indexed = yield* Effect.forEach(
      course.beats,
      (beat) =>
        reuse
          .index({ courseId, owner, beat })
          .pipe(
            Effect.mapError(
              (error) => new StarterRejected({ courseId, problems: [`Beat "${beat.title}": ${error.message}`] })
            )
          ),
      { concurrency: 1 }
    )
    const before = yield* store.listCourseVersions({ courseId, viewer: owner }).pipe(Effect.mapError(refused))
    const published = yield* store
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
    const beatsAdded = indexed.filter(({ added }) => added).length
    // The versions listed are only the shared ones, so a first publish or a new version shows as a different latest.
    const changed =
      published.version !== before[0]?.version ||
      beatsAdded > 0 ||
      sources.some(({ indexed: fresh, reused }) => fresh || !reused)
    const seeded: SeededCourse = {
      courseId,
      version: published.version,
      sources,
      beatsAdded,
      beatsKept: indexed.length - beatsAdded,
      diagramsChecked
    }
    return { seeded, changed }
  })

  return Effect.forEach(options.library ?? STARTER_LIBRARY, seedOne, { concurrency: 1 }).pipe(
    Effect.map((all) => ({
      courses: all.map(({ seeded }) => seeded),
      unchanged: all.every(({ changed }) => !changed)
    })),
    // @effect-diagnostics-next-line strictEffectProvide:off -- the seed is its own entry point: it builds its services once, around the whole run
    Effect.provide(services)
  )
}
