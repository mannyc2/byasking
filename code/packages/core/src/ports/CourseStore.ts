import { Context, DateTime, Effect, Equal, Layer, Ref, Result } from "effect"
import type { CourseId, LearnerId, SkillId, SkillSeed } from "@tutor/domain"
import { CourseVersion, InvalidSkillMap, UnknownCourse, validateSkillMap } from "@tutor/domain"
import type * as Catalogue from "../capabilities/catalogue.ts"
import type { SavedBeat } from "../capabilities/corpus.ts"
import * as Corpus from "./CorpusSearch.ts"

/**
 * What the owner's totals count, and by how much each event moves them. An event says nothing about who did it. `active`
 * starts again every week, and a learner's own store sends it at most once in one.
 */
export const COUNTED = {
  enrolled: { of: "enrolled", by: 1 },
  left: { of: "enrolled", by: -1 },
  active: { of: "active", by: 1 },
  finished: { of: "finished", by: 1 },
  unfinished: { of: "finished", by: -1 }
} as const
export type CountEvent = keyof typeof COUNTED

/** Who is asking. Null is a visitor who isn't signed in, and sees what anyone with the link sees. */
export type Viewer = LearnerId | null

interface Seen {
  readonly courseId: CourseId
  readonly viewer: Viewer
}
interface Owned {
  readonly courseId: CourseId
  readonly owner: LearnerId
}
/** It names the course and no one on it. */
interface Counted {
  readonly courseId: CourseId
  readonly event: CountEvent
}

type NotMine = UnknownCourse | Corpus.NotCourseOwner

/**
 * The shared catalogue: courses, their versions, texts and saved beats. Nothing a learner does is in it. A course someone
 * may not see is `UnknownCourse`, the same as one that isn't there. Sources added since the last publish stay the
 * owner's own until the next one, since that is when the owner says they may be shared.
 */
export class CourseStore extends Context.Service<
  CourseStore,
  {
    /** Puts an owner's course in the catalogue, private, with its first version a draft. Doing it again changes nothing. */
    readonly createSharedCourse: (
      input: Owned & { readonly title: string; readonly description: string; readonly skills: ReadonlyArray<SkillSeed> }
    ) => Effect.Effect<Catalogue.SharedCourse, InvalidSkillMap | NotMine>
    readonly getSharedCourse: (input: Seen) => Effect.Effect<Catalogue.SharedCourse, UnknownCourse>
    /** Public courses, newest first, whose title or description has every word of `query`. */
    readonly listPublicCourses: (input: {
      readonly query: string
      readonly after?: CourseId | undefined
      readonly limit: number
    }) => Effect.Effect<Catalogue.CataloguePage>
    readonly publishCourse: (
      input: Catalogue.PublishInput
    ) => Effect.Effect<Catalogue.SharedCourse, NotMine | Corpus.RightsNotConfirmed | InvalidSkillMap>
    /** The latest published version to learn from, which no later publish changes. It keeps no trace of who asked. */
    readonly copyCourse: (input: Seen) => Effect.Effect<Catalogue.CourseCopy, UnknownCourse>
    /** Every version that was shared, newest first. */
    readonly listCourseVersions: (input: Seen) => Effect.Effect<ReadonlyArray<Catalogue.CourseEdition>, UnknownCourse>
    readonly getOwnerCounts: (input: Owned) => Effect.Effect<Catalogue.OwnerCounts, NotMine>
    /** Counts for a course that's gone are dropped. */
    readonly recordAnonymousCountEvent: (input: Counted) => Effect.Effect<void>
    /** Keeps what was said, and not who said it. */
    readonly reportCourse: (
      input: Seen & { readonly reason: Catalogue.ReportReason; readonly details: string }
    ) => Effect.Effect<void, UnknownCourse>
    readonly addSource: (
      input: Corpus.NewSource
    ) => Effect.Effect<Corpus.SourceAdded, NotMine | Corpus.SourceUnreadable>
    readonly listSources: (input: Seen) => Effect.Effect<ReadonlyArray<Corpus.SourceView>, UnknownCourse>
    readonly getPassage: (
      input: Seen & Corpus.RefRange & { readonly sourceId: Corpus.SourceId }
    ) => Effect.Effect<Corpus.Passage, UnknownCourse | Corpus.UnknownSource | Corpus.UnknownPassage>
    /** Saves a beat to the course's latest version. Check its citations first: the store takes `refs` as given. */
    readonly saveBeat: (
      input: Owned & Pick<SavedBeat, "skillId" | "title" | "refs" | "payload" | "pinned">
    ) => Effect.Effect<SavedBeat, NotMine>
    /** Pinned ones first, then the newest. */
    readonly findBeats: (
      input: Seen & { readonly skillId?: SkillId | undefined; readonly ref?: string | undefined }
    ) => Effect.Effect<ReadonlyArray<SavedBeat>, UnknownCourse>
  }
>()("@tutor/core/ports/CourseStore") {
  /** For tests: the same rules over a map. A source splits at its bracketed marks, whatever its scheme. */
  static readonly inMemory = Layer.effect(
    CourseStore,
    Effect.suspend(() => makeInMemory)
  )
}

/** Weeks start on Monday, UTC. The first of them began on Monday 29 December 1969. */
export const weekOf = (now: DateTime.Utc): number => Math.floor((DateTime.toEpochMillis(now) / 86_400_000 + 3) / 7)

/**
 * The version a publish leaves a course at. A draft is published as it stands. After that a change makes a new version,
 * and publishing the same thing again makes none, so learners are never offered an update with nothing in it.
 */
export const decidePublish = (
  latest: Catalogue.CourseEdition,
  input: Catalogue.PublishInput,
  { now, sourcesAdded }: { readonly now: DateTime.Utc; readonly sourcesAdded: boolean }
): Result.Result<Catalogue.CourseEdition, Corpus.RightsNotConfirmed | InvalidSkillMap> => {
  const { courseId, rightsConfirmed, skills = latest.skills, summary, title = latest.title, visibility } = input
  if (visibility === "private") return Result.succeed(latest)
  if (visibility === "public" && !rightsConfirmed) return Result.fail(new Corpus.RightsNotConfirmed({ courseId }))
  const problems = validateSkillMap(skills)
  if (problems.length > 0) return Result.fail(new InvalidSkillMap({ problems }))
  const next = { title, skills, summary, publishedAt: now }
  if (latest.publishedAt === null) return Result.succeed({ ...next, version: latest.version })
  const same = !sourcesAdded && title === latest.title && Equal.equals(skills, latest.skills)
  return Result.succeed(same ? latest : { ...next, version: CourseVersion.make(latest.version + 1) })
}

/** A course on the test layer's shelf. Its latest edition comes first. */
interface Shelved extends Owned {
  readonly description: string
  readonly visibility: Catalogue.Visibility
  readonly editions: readonly [Catalogue.CourseEdition, ...ReadonlyArray<Catalogue.CourseEdition>]
  readonly counts: Catalogue.OwnerCounts & { readonly week: number }
  readonly sources: ReadonlyArray<Corpus.Passage>
  readonly beats: ReadonlyArray<SavedBeat>
}

const viewOf = ({ editions: [latest], ...course }: Shelved, viewer: Viewer): Catalogue.SharedCourse => {
  const { courseId, description, owner, visibility } = course
  const { publishedAt, skills, title, version } = latest
  return { courseId, title, description, visibility, version, skills, publishedAt, mine: owner === viewer }
}

const sourcesFor = ({ editions, owner, sources }: Shelved, viewer: Viewer) =>
  sources.filter(({ source }) => owner === viewer || Corpus.isShared(source, editions[0].publishedAt))

const markedUnits = (text: string): ReadonlyArray<Corpus.PassageUnit> =>
  Array.from(text.matchAll(/\[([\w.-]+)\]([^[]*)/g), ([, ref = "", words = ""]) => {
    return { ref, text: words.trim(), original: null }
  })

const makeInMemory = Effect.gen(function* () {
  const search = yield* Corpus.CorpusSearch
  const shelf = yield* Ref.make<ReadonlyMap<CourseId, Shelved>>(new Map())
  const put = (course: Shelved) => Ref.update(shelf, (all) => new Map(all).set(course.courseId, course))
  const open = Effect.fnUntraced(function* ({ courseId, viewer }: Seen) {
    const course = (yield* Ref.get(shelf)).get(courseId)
    if (course !== undefined && (course.visibility !== "private" || course.owner === viewer)) return course
    return yield* new UnknownCourse({ courseId })
  })
  const openOwn = Effect.fnUntraced(function* ({ courseId, owner }: Owned) {
    const course = yield* open({ courseId, viewer: owner })
    return course.owner === owner ? course : yield* new Corpus.NotCourseOwner({ courseId })
  })

  return CourseStore.of({
    createSharedCourse: Effect.fnUntraced(function* ({ courseId, description, owner, skills, title }) {
      const problems = validateSkillMap(skills)
      if (problems.length > 0) return yield* new InvalidSkillMap({ problems })
      if (!(yield* Ref.get(shelf)).has(courseId)) {
        const draft = { version: CourseVersion.make(1), title, skills, summary: "", publishedAt: null }
        const counts = { enrolled: 0, activeThisWeek: 0, finished: 0, week: 0 }
        const empty = { visibility: "private", counts, sources: [], beats: [] } as const
        yield* put({ courseId, owner, description, editions: [draft], ...empty })
      }
      const course = yield* openOwn({ courseId, owner })
      return viewOf(course, owner)
    }),
    getSharedCourse: (seen) => Effect.map(open(seen), (course) => viewOf(course, seen.viewer)),
    listPublicCourses: Effect.fnUntraced(function* ({ after, limit, query }) {
      const words = query.toLowerCase().split(/\s+/)
      const listed = Array.from((yield* Ref.get(shelf)).values(), (course): Catalogue.CatalogueEntry | null => {
        const { courseId, description, skills, title, version, visibility } = viewOf(course, null)
        const said = `${title} ${description}`.toLowerCase()
        if (visibility !== "public" || !words.every((word) => said.includes(word))) return null
        const sources = sourcesFor(course, null).length
        return { courseId, title, description, version, skills: skills.length, sources }
      })
      const found = listed.filter((entry) => entry !== null).toReversed()
      const rest = found.slice(found.findIndex(({ courseId }) => courseId === after) + 1)
      const courses = rest.slice(0, limit)
      return { courses, nextAfter: rest.length > limit ? (courses.at(-1)?.courseId ?? null) : null }
    }),
    publishCourse: Effect.fnUntraced(function* (input) {
      const course = yield* openOwn(input)
      const [latest, ...earlier] = course.editions
      const sourcesAdded = course.sources.length > sourcesFor(course, null).length
      const decided = decidePublish(latest, input, { now: yield* DateTime.now, sourcesAdded })
      const next = yield* Effect.fromResult(decided)
      const { description = course.description, visibility } = input
      const kept = next.version === latest.version ? earlier : [latest, ...earlier]
      const published = { ...course, description, visibility, editions: [next, ...kept] } as const
      yield* put(published)
      return viewOf(published, input.owner)
    }),
    copyCourse: Effect.fnUntraced(function* (seen) {
      const { courseId, publishedAt, skills, title, version } = viewOf(yield* open(seen), seen.viewer)
      return publishedAt === null ? yield* new UnknownCourse({ courseId }) : { courseId, version, title, skills }
    }),
    listCourseVersions: (seen) =>
      Effect.map(open(seen), ({ editions }) => editions.filter(({ publishedAt }) => publishedAt !== null)),
    getOwnerCounts: Effect.fnUntraced(function* (owned) {
      const { activeThisWeek, enrolled, finished, week } = (yield* openOwn(owned)).counts
      return { enrolled, activeThisWeek: week === weekOf(yield* DateTime.now) ? activeThisWeek : 0, finished }
    }),
    recordAnonymousCountEvent: Effect.fnUntraced(function* ({ courseId, event }) {
      const course = (yield* Ref.get(shelf)).get(courseId)
      if (course === undefined) return
      const now = weekOf(yield* DateTime.now)
      const { enrolled, finished, week, ...was } = course.counts
      const activeThisWeek = (week === now ? was.activeThisWeek : 0) + (event === "active" ? 1 : 0)
      const { by, of } = COUNTED[event]
      const step = (name: "enrolled" | "finished", count: number) => Math.max(0, count + (of === name ? by : 0))
      const counts = { enrolled: step("enrolled", enrolled), finished: step("finished", finished) }
      yield* put({ ...course, counts: { ...counts, activeThisWeek, week: now } })
    }),
    reportCourse: (seen) => Effect.asVoid(open(seen)),
    addSource: Effect.fnUntraced(function* (input) {
      const { courseId, edition, licence, owner, referenceScheme, text, title, translator } = input
      const course = yield* openOwn({ courseId, owner })
      const units = markedUnits(text)
      if (units.length === 0) return yield* new Corpus.SourceUnreadable({ field: "text", scheme: referenceScheme })
      const known = course.sources.find((one) => Equal.equals(one.units, units))
      if (known !== undefined) return { source: known.source, reused: true }
      const sourceId = Corpus.SourceId.make(`${courseId}:${course.sources.length + 1}`)
      const now = { status: "ready", createdAt: yield* DateTime.now } as const
      const described = {
        title,
        edition,
        translator,
        licence,
        referenceScheme,
        includesOriginal: input.includeOriginal
      }
      const source = { sourceId, ...described, ...now }
      yield* put({ ...course, sources: [...course.sources, { source, units }] })
      yield* search.indexChunks(
        sourceId,
        units.map((unit, seq) => ({ ...unit, courseId, seq }))
      )
      return { source, reused: false }
    }),
    listSources: (seen) =>
      Effect.map(open(seen), (course) => sourcesFor(course, seen.viewer).map(({ source }) => source)),
    getPassage: Effect.fnUntraced(function* ({ from, sourceId, to, ...seen }) {
      const shown = sourcesFor(yield* open(seen), seen.viewer)
      const found = shown.find(({ source }) => source.sourceId === sourceId)
      if (found === undefined) return yield* new Corpus.UnknownSource({ sourceId })
      const units = Corpus.unitsIn(found.units, { from, to })
      return units.length > 0
        ? { ...found, units }
        : yield* new Corpus.UnknownPassage({ sourceId, ref: Corpus.rangeText({ from, to }) })
    }),
    saveBeat: Effect.fnUntraced(function* ({ courseId, owner, ...beat }) {
      const course = yield* openOwn({ courseId, owner })
      const beatId = `${courseId}:${course.beats.length + 1}`
      const { version } = course.editions[0]
      const saved = { ...beat, beatId, courseId, version, createdAt: yield* DateTime.now }
      yield* put({ ...course, beats: [saved, ...course.beats] })
      return saved
    }),
    findBeats: ({ ref, skillId, ...seen }) =>
      Effect.map(open(seen), ({ beats }) =>
        beats
          .filter(
            (beat) => (skillId ?? beat.skillId) === beat.skillId && (ref === undefined || beat.refs.includes(ref))
          )
          .toSorted((a, b) => Number(b.pinned) - Number(a.pinned))
      )
  })
})
