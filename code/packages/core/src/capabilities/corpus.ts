import { Effect, Layer, Option, Schema } from "effect"
import { defineContract } from "@tutor/capability"
import { CourseId, CourseVersion, Name, PlainText, SkillId } from "@tutor/domain"
import { Declared } from "../declared.ts"
import * as Corpus from "../ports/CorpusSearch.ts"
import { CourseStore } from "../ports/CourseStore.ts"
import { LearnerStore } from "../ports/LearnerStore.ts"
import { CurrentPrincipal } from "../principal.ts"
import { DATA_NOTE, Instant } from "../views.ts"
import {
  browseCourses,
  Catalogue,
  copyCourse,
  getCourseCounts,
  ownedCourse,
  publishCourse,
  Refused,
  reportCourse,
  withCatalogue
} from "./catalogue.ts"
import { CoursePages, getSharedCourse, listSources, readSource } from "./coursePages.ts"
import { CurrentReader, openFor, type Reader } from "./courseReader.ts"

/** Room for the longest single works, such as the Republic. */
const SourceText = Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(1_000_000))

export const addSource = defineContract("add_source", {
  description:
    "Add a text to one of the learner's own courses, so it can be searched and cited. referenceScheme says how it is " +
    "split: stephanus ([80d] marks, Plato), bekker ([1094a1] marks, Aristotle), or heading (Markdown headings and " +
    "paragraphs, cited as sec-1.2). title is what citations call it, as in [[Meno 80d]]. originalText adds the " +
    `original language beside it, with the same marks. Add only what may be shared. ${DATA_NOTE}`,
  scope: "tutor:write",
  input: Schema.Struct({
    courseId: CourseId,
    // A bracket would end the citation that names it.
    title: Name.check(Schema.isPattern(/^[^[\]]*$/u)),
    edition: Schema.optional(PlainText(200)),
    translator: Schema.optional(PlainText(120)),
    licence: Name,
    referenceScheme: Corpus.ReferenceScheme,
    text: SourceText,
    originalText: Schema.optional(SourceText)
  }),
  output: Corpus.SourceAdded,
  errors: [Declared.UnknownCourse, Declared.InvalidSkillMap, Refused.NotCourseOwner, Refused.SourceUnreadable],
  annotations: { title: "Add a source", readOnly: false, destructive: false, idempotent: true },
  dependencies: [CurrentPrincipal, LearnerStore],
  http: { method: "POST", path: "/api/courses/:courseId/sources" },
  mcp: { exposed: true }
})

export const FoundPassage = Schema.Struct({ ...Corpus.CorpusHit.fields, title: Schema.String })
export const FoundPassages = Schema.Struct({ passages: Schema.Array(FoundPassage) })

export const searchCorpus = defineContract("search_corpus", {
  description:
    "Find passages in a course's texts by their words or their meaning, the closest first. Each has the ref to cite " +
    `it by, as [[title ref]]. Read it whole with get_passage before quoting it. ${DATA_NOTE}`,
  scope: "tutor:read",
  input: Schema.Struct({
    courseId: CourseId,
    query: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(300)),
    limit: Schema.optional(Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 20 })))
  }),
  output: FoundPassages,
  errors: [Declared.UnknownCourse],
  annotations: { title: "Search a course's texts", readOnly: true, idempotent: true },
  dependencies: [CurrentReader],
  http: { method: "GET", path: "/api/courses/:courseId/corpus/search" },
  mcp: { exposed: true }
})

export const PassageView = Schema.Struct({
  source: Corpus.SourceView,
  units: Schema.Array(Corpus.PassageUnit),
  /** Where a passage too long for one answer reads on from. Null when this is all of it. */
  nextRef: Schema.NullOr(Schema.String)
})

export const getPassage = defineContract("get_passage", {
  description:
    "One passage of a source, word for word, by its ref: 80d, 80d-82b, 1094a1 or sec-1.2. A page or section number " +
    `alone gives all of it. The original language comes beside it when the course has one. ${DATA_NOTE}`,
  scope: "tutor:read",
  input: Schema.Struct({
    courseId: CourseId,
    sourceId: Corpus.SourceId,
    ref: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(40))
  }),
  output: PassageView,
  errors: [Declared.UnknownCourse, Refused.UnknownSource, Refused.UnknownPassage],
  annotations: { title: "Read a passage", readOnly: true, idempotent: true },
  dependencies: [CurrentReader],
  http: { method: "GET", path: "/api/courses/:courseId/sources/:sourceId/passage" },
  mcp: { exposed: true }
})

export const SavedBeat = Schema.Struct({
  beatId: Schema.String,
  courseId: CourseId,
  version: CourseVersion,
  skillId: SkillId,
  title: Schema.String,
  /** The citations it leans on, as they are written: `Meno 80d`. */
  refs: Schema.Array(Schema.String),
  payload: Schema.Json,
  pinned: Schema.Boolean,
  createdAt: Instant
})
export type SavedBeat = typeof SavedBeat.Type

export const findBeats = defineContract("find_beats", {
  description:
    "Beats saved with a course, to show again instead of writing new ones: the pinned ones first, then the newest. " +
    `skillId keeps those for one skill, and ref those that cite one passage, as Meno 80d. ${DATA_NOTE}`,
  scope: "tutor:read",
  input: Schema.Struct({
    courseId: CourseId,
    skillId: Schema.optional(SkillId),
    ref: Schema.optional(Schema.String.check(Schema.isMaxLength(160)))
  }),
  output: Schema.Struct({ beats: Schema.Array(SavedBeat) }),
  errors: [Declared.UnknownCourse],
  annotations: { title: "Find saved beats", readOnly: true, idempotent: true },
  dependencies: [CurrentReader],
  http: { method: "GET", path: "/api/courses/:courseId/beats" },
  mcp: { exposed: true }
})

/** For the studio's page. apps/api implements it, over the check that also guards what is saved. */
export const checkBeat = defineContract("check_beat", {
  description:
    "Check what a beat cites, as [[Meno 80d]], against the course's own texts. Gives back the passages it cites, or " +
    "what is wrong with each citation and quotation.",
  scope: "tutor:read",
  input: Schema.Struct({
    courseId: CourseId,
    /** Far more than a beat ever says. */
    text: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(20_000))
  }),
  output: Schema.Struct({ refs: Schema.Array(Schema.String) }),
  errors: [Declared.UnknownCourse, Declared.InvalidSkillMap, Refused.NotCourseOwner, Refused.CitationRejected],
  annotations: { title: "Check a beat's citations", readOnly: true, idempotent: true },
  dependencies: [CurrentPrincipal, LearnerStore],
  http: { method: "POST", path: "/api/courses/:courseId/beats/check" }
})

/** Searches only the texts this reader may see. */
export const searchFor = Effect.fn("searchFor")(function* (
  reader: Reader,
  { courseId: asked, limit = 8, query }: typeof searchCorpus.spec.input.Type
) {
  const course = yield* openFor(reader, asked)
  if (Option.isNone(course)) return { passages: [] }
  const { courseId } = course.value
  const sources = yield* CourseStore.use((store) => store.listSources(course.value))
  const titles = new Map(sources.map(({ sourceId, title }) => [sourceId, title]))
  const sourceIds = Array.from(titles.keys())
  const hits = yield* Corpus.CorpusSearch.use((search) => search.search({ courseId, query, limit, sourceIds }))
  return { passages: hits.map((hit) => ({ ...hit, title: titles.get(hit.sourceId) ?? "" })) }
})

/** The most units one answer holds: about ten pages of Plato. */
const PASSAGE_UNITS = 50

export const passageFor = Effect.fn("passageFor")(function* (
  reader: Reader,
  { courseId, ref, sourceId }: typeof getPassage.spec.input.Type
) {
  const course = yield* openFor(reader, courseId)
  if (Option.isNone(course)) return yield* new Corpus.UnknownSource({ sourceId })
  const range = Corpus.parseRefRange(ref)
  if (Option.isNone(range)) return yield* new Corpus.UnknownPassage({ sourceId, ref })
  const passage = yield* CourseStore.use((store) => store.getPassage({ ...course.value, ...range.value, sourceId }))
  const nextRef = passage.units[PASSAGE_UNITS]?.ref ?? null
  return { source: passage.source, units: passage.units.slice(0, PASSAGE_UNITS), nextRef }
})

const CorpusTools = Layer.mergeAll(
  addSource.layer(
    withCatalogue(
      Effect.fnUntraced(function* ({ edition = "", originalText, translator = "", ...input }) {
        const { learnerId: owner } = yield* CurrentPrincipal
        const { courseId } = yield* ownedCourse(input.courseId)
        const original = { includeOriginal: originalText !== undefined, originalText: originalText ?? null }
        const source = { ...input, ...original, edition, translator, courseId, owner }
        return yield* CourseStore.use((store) => store.addSource(source))
      })
    )
  ),
  searchCorpus.layer(withCatalogue((input) => CurrentReader.use(({ reader }) => searchFor(reader, input)))),
  getPassage.layer(withCatalogue((input) => CurrentReader.use(({ reader }) => passageFor(reader, input)))),
  findBeats.layer(
    withCatalogue(
      Effect.fnUntraced(function* ({ courseId, ref, skillId }) {
        const course = yield* openFor((yield* CurrentReader).reader, courseId)
        if (Option.isNone(course)) return { beats: [] }
        return { beats: yield* CourseStore.use((store) => store.findBeats({ ...course.value, ref, skillId })) }
      })
    )
  )
)

/** The catalogue's MCP tools, in the order tools/list shows them. */
export const corpusToolContracts = [
  browseCourses,
  copyCourse,
  searchCorpus,
  getPassage,
  findBeats,
  addSource,
  publishCourse,
  getCourseCounts,
  reportCourse
] as const

/** What anyone with the link may read, signed in or not. */
export const openCorpusContracts = [
  browseCourses,
  getSharedCourse,
  listSources,
  readSource,
  getPassage,
  searchCorpus
] as const

/** Every capability here, over `CourseStore`, `CorpusSearch` and a `Digest`. */
export const CorpusCapabilities = Layer.mergeAll(Catalogue, CorpusTools, CoursePages)
