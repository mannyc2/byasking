import { Effect, Layer, Option, Schema } from "effect"
import { Digest } from "effect/crypto"
import * as HttpApiSchema from "effect/http-api/HttpApiSchema"
import { defineContract } from "@tutor/capability"
import { CourseId, CourseVersion, EventId, type LearnerId, PlainText, SkillSeed } from "@tutor/domain"
import { Declared, writeRefusals } from "../declared.ts"
import * as Corpus from "../ports/CorpusSearch.ts"
import { CourseStore, type Viewer } from "../ports/CourseStore.ts"
import { LearnerStore } from "../ports/LearnerStore.ts"
import { CurrentPrincipal } from "../principal.ts"
import { DATA_NOTE, Instant } from "../views.ts"

/** Private to its owner, open to anyone with the link, or listed for everyone. */
export const Visibility = Schema.Literals(["private", "link", "public"])
export type Visibility = typeof Visibility.Type

/** A course in the catalogue, at its latest version. It never says who owns it, only whether the reader does. */
export const SharedCourse = Schema.Struct({
  courseId: CourseId,
  title: Schema.String,
  description: Schema.String,
  visibility: Visibility,
  version: CourseVersion,
  skills: Schema.Array(SkillSeed),
  /** When this version was first shared. Null while nobody but the owner has seen it. */
  publishedAt: Schema.NullOr(Instant),
  mine: Schema.Boolean
})
export type SharedCourse = typeof SharedCourse.Type

/** One version, with what changed in the owner's words. A draft until it has a `publishedAt`, and never changed after. */
export interface CourseEdition extends Pick<SharedCourse, "version" | "title" | "skills" | "publishedAt"> {
  readonly summary: string
}

export const CatalogueEntry = Schema.Struct({
  courseId: CourseId,
  title: Schema.String,
  description: Schema.String,
  version: CourseVersion,
  skills: Schema.Int,
  sources: Schema.Int
})
export type CatalogueEntry = typeof CatalogueEntry.Type

export const CataloguePage = Schema.Struct({
  courses: Schema.Array(CatalogueEntry),
  /** Send it as `after` for the next page; null on the last one. */
  nextAfter: Schema.NullOr(CourseId)
})
export type CataloguePage = typeof CataloguePage.Type

/** What a learner who starts a shared course gets: one version, which no later publish changes. */
export type CourseCopy = Pick<SharedCourse, "courseId" | "version" | "title" | "skills">

/** All an owner learns about the people on their course, but for those who ask to be shown on it. */
export const OwnerCounts = Schema.Struct({ enrolled: Schema.Int, activeThisWeek: Schema.Int, finished: Schema.Int })
export type OwnerCounts = typeof OwnerCounts.Type

/** An owner's new version, as the store takes it. What is left out stays as it was. */
export interface PublishInput {
  readonly courseId: CourseId
  readonly owner: LearnerId
  readonly visibility: Visibility
  /** The owner says they may share every source in it. */
  readonly rightsConfirmed: boolean
  readonly title?: string | undefined
  readonly description?: string | undefined
  readonly skills?: ReadonlyArray<SkillSeed> | undefined
  readonly summary: string
}

/** `Declared`, for the refusals only the catalogue gives. */
export const Refused = {
  UnknownSource: Corpus.UnknownSource.pipe(HttpApiSchema.status(404)),
  UnknownPassage: Corpus.UnknownPassage.pipe(HttpApiSchema.status(404)),
  NotCourseOwner: Corpus.NotCourseOwner.pipe(HttpApiSchema.status(403)),
  RightsNotConfirmed: Corpus.RightsNotConfirmed.pipe(HttpApiSchema.status(422)),
  SourceUnreadable: Corpus.SourceUnreadable.pipe(HttpApiSchema.status(422)),
  CitationRejected: Corpus.CitationRejected.pipe(HttpApiSchema.status(422))
} as const

export const browseCourses = defineContract("browse_courses", {
  description:
    "Public courses anyone can start, newest first. query keeps the ones whose title or description has every word " +
    `of it. Start one with copy_course. ${DATA_NOTE}`,
  scope: "tutor:read",
  input: Schema.Struct({
    query: Schema.optional(Schema.String.check(Schema.isMaxLength(200))),
    after: Schema.optional(CourseId),
    limit: Schema.optional(Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 50 })))
  }),
  output: CataloguePage,
  errors: [],
  annotations: { title: "Browse courses", readOnly: true, idempotent: true },
  dependencies: [],
  http: { method: "GET", path: "/api/catalogue" },
  mcp: { exposed: true }
})

export const copyCourse = defineContract("copy_course", {
  description:
    "Start a shared course: the learner gets its skill map as it is now, and the owner's later changes don't touch " +
    `it. The owner sees one more learner, and not who. Send a new eventId; reuse it only when retrying. ${DATA_NOTE}`,
  scope: "tutor:write",
  input: Schema.Struct({ eventId: EventId, courseId: CourseId }),
  output: Schema.Struct({
    /** The course's id from here on, for start_session and the rest. */
    courseId: CourseId,
    title: Schema.String,
    skills: Schema.Int,
    /** The version just copied, or null when the learner already had the course. */
    version: Schema.NullOr(CourseVersion)
  }),
  errors: [Declared.UnknownCourse, Declared.InvalidSkillMap, Declared.CoursePinned, ...writeRefusals],
  annotations: { title: "Start a shared course", readOnly: false, destructive: false, idempotent: true },
  dependencies: [CurrentPrincipal, LearnerStore],
  http: { method: "POST", path: "/api/catalogue/:courseId/copy" },
  mcp: { exposed: true }
})

export const publishCourse = defineContract("publish_course", {
  description:
    "Say who can open one of the learner's own courses: private, link (anyone with the link) or public (listed). " +
    "Sharing a changed course makes a new version; people already on it keep theirs. Going public needs " +
    "rightsConfirmed, the learner's own word that they may share every text in it: ask them, and never answer " +
    `for them. ${DATA_NOTE}`,
  scope: "tutor:manage",
  input: Schema.Struct({
    courseId: CourseId,
    visibility: Visibility,
    rightsConfirmed: Schema.Boolean,
    description: Schema.optional(PlainText(500)),
    /** What changed, for the people already on it. */
    summary: Schema.optional(PlainText(500))
  }),
  output: SharedCourse,
  errors: [Declared.UnknownCourse, Declared.InvalidSkillMap, Refused.NotCourseOwner, Refused.RightsNotConfirmed],
  annotations: { title: "Share a course", readOnly: false, destructive: false, idempotent: true },
  dependencies: [CurrentPrincipal, LearnerStore],
  http: { method: "POST", path: "/api/catalogue/:courseId/publish" },
  mcp: { exposed: true }
})

export const getCourseCounts = defineContract("get_course_counts", {
  description:
    "How many people are on one of the learner's own shared courses: enrolled, active this week and finished. " +
    "Totals only: who they are is each learner's own to show, on the course's page.",
  scope: "tutor:read",
  input: Schema.Struct({ courseId: CourseId }),
  output: OwnerCounts,
  errors: [Declared.UnknownCourse, Refused.NotCourseOwner],
  annotations: { title: "Count a course's learners", readOnly: true, idempotent: true },
  dependencies: [CurrentPrincipal],
  http: { method: "GET", path: "/api/catalogue/:courseId/counts" },
  mcp: { exposed: true }
})

export const ReportReason = Schema.Literals(["copyright", "harmful", "inaccurate", "spam", "other"])
export type ReportReason = typeof ReportReason.Type

export const reportCourse = defineContract("report_course", {
  description: "Report a shared course to the people who run the site, when the learner asks to. It isn't signed.",
  scope: "tutor:write",
  input: Schema.Struct({ courseId: CourseId, reason: ReportReason, details: Schema.optional(PlainText(1000)) }),
  output: Schema.Struct({ outcome: Schema.Literal("reported") }),
  errors: [Declared.UnknownCourse],
  annotations: { title: "Report a course", readOnly: false, destructive: false, idempotent: false },
  dependencies: [CurrentPrincipal],
  http: { method: "POST", path: "/api/catalogue/:courseId/report" },
  mcp: { exposed: true }
})

/** What the catalogue's handlers are built over. The caller comes with each request. */
export type CatalogueServices = CourseStore | Corpus.CorpusSearch | Digest.Digest

/** A handler over the services its layer was built with, so a request only has to bring its caller. */
export const withCatalogue = <In, A, E, R>(handler: (input: In) => Effect.Effect<A, E, R>) =>
  Effect.map(
    Effect.context<CatalogueServices>(),
    (services) => (input: In) => Effect.provideContext(handler(input), services)
  )

/**
 * The catalogue's id for a learner's own course. Learners name their courses themselves, so two can both have a "meno":
 * a hash of the owner's id and theirs keeps them apart, and says nothing about who the owner is.
 */
export const catalogueId = Effect.fnUntraced(function* (owner: LearnerId, own: CourseId) {
  const digest = yield* Digest.Digest
  const hash = yield* digest.digestHex(Digest.sha256, new TextEncoder().encode(`${owner}\n${own}`))
  return CourseId.make(`${own.slice(0, 51)}-${hash.slice(0, 12)}`)
})

/** The owner's own id for a course of theirs, undoing {@link catalogueId}. A long one comes back cut to 51. */
export const ownId = (courseId: CourseId) => CourseId.make(courseId.replace(/-[0-9a-f]{12}$/, ""))

/** Finds a course by the catalogue's id, or by the reader's own id for a course of theirs, which comes first. */
export const findCourse = Effect.fn("findCourse")(function* (viewer: Viewer, courseId: CourseId) {
  const store = yield* CourseStore
  const shared = store.getSharedCourse({ courseId, viewer })
  if (viewer === null) return yield* shared
  const own = store.getSharedCourse({ courseId: yield* catalogueId(viewer, courseId), viewer })
  return yield* Effect.catchTag(own, "UnknownCourse", () => shared)
})

/** The caller's own course in the catalogue. One that was never there is put in, private, from their own map. */
export const ownedCourse = Effect.fn("ownedCourse")(function* (courseId: CourseId) {
  const { learnerId: owner } = yield* CurrentPrincipal
  const [learner, store] = [yield* LearnerStore, yield* CourseStore]
  const found = yield* Effect.option(findCourse(owner, courseId))
  if (Option.isSome(found)) {
    return found.value.mine ? found.value : yield* new Corpus.NotCourseOwner({ courseId })
  }
  const { skills, title } = yield* learner.getCourse({ courseId })
  const own = { owner, courseId: yield* catalogueId(owner, courseId), title, description: "", skills: mapOf(skills) }
  return yield* store.createSharedCourse(own)
})

/** A learner's map without the learner: no levels, dates or misconceptions. */
const mapOf = (skills: ReadonlyArray<{ readonly skillId: SkillSeed["id"] } & Omit<SkillSeed, "id">>) =>
  skills.map(({ name, prerequisites, skillId }): SkillSeed => ({ id: skillId, name, prerequisites }))

export const Catalogue = Layer.mergeAll(
  browseCourses.layer(
    withCatalogue(({ after, limit = 20, query = "" }) =>
      CourseStore.use((store) => store.listPublicCourses({ after, limit, query: query.trim() }))
    )
  ),
  copyCourse.layer(
    withCatalogue(
      Effect.fnUntraced(function* ({ courseId: asked, eventId }) {
        const { learnerId: viewer } = yield* CurrentPrincipal
        const [learner, store] = [yield* LearnerStore, yield* CourseStore]
        const { courseId, mine } = yield* findCourse(viewer, asked)
        const had = yield* Effect.option(learner.getCourse({ courseId: mine ? ownId(courseId) : courseId }))
        if (Option.isSome(had)) {
          const { skills, title } = had.value
          return { courseId: had.value.courseId, title, skills: skills.length, version: null }
        }
        const { skills, title, version } = yield* store.copyCourse({ courseId, viewer })
        yield* learner.createCourse({ eventId, courseId, title, skills })
        yield* store.recordAnonymousCountEvent({ courseId, event: "enrolled" })
        return { courseId, title, skills: skills.length, version }
      }, Effect.unwrapReason("WriteRefused"))
    )
  ),
  publishCourse.layer(
    withCatalogue(
      Effect.fnUntraced(function* ({ courseId: asked, summary = "", ...input }) {
        const { learnerId: owner } = yield* CurrentPrincipal
        const [learner, store] = [yield* LearnerStore, yield* CourseStore]
        const { courseId } = yield* ownedCourse(asked)
        // The owner keeps working on their own copy, so that is what gets published while they still have it.
        const own = yield* Effect.option(learner.getCourse({ courseId: ownId(courseId) }))
        const map = Option.isSome(own) ? { title: own.value.title, skills: mapOf(own.value.skills) } : {}
        return yield* store.publishCourse({ ...input, ...map, courseId, owner, summary })
      })
    )
  ),
  getCourseCounts.layer(
    withCatalogue(
      Effect.fnUntraced(function* (input) {
        const { learnerId: owner } = yield* CurrentPrincipal
        const { courseId } = yield* findCourse(owner, input.courseId)
        return yield* CourseStore.use((store) => store.getOwnerCounts({ courseId, owner }))
      })
    )
  ),
  reportCourse.layer(
    withCatalogue(
      Effect.fnUntraced(function* ({ courseId: asked, details = "", reason }) {
        const { learnerId: viewer } = yield* CurrentPrincipal
        const { courseId } = yield* findCourse(viewer, asked)
        yield* CourseStore.use((store) => store.reportCourse({ courseId, viewer, reason, details }))
        return { outcome: "reported" } as const
      })
    )
  )
)
