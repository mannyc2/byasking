/** The learner's courses and the shared ones, as every screen lists them. */
import { type CataloguePage, ownId } from "@tutor/core/capabilities/catalogue"
import type { CourseDetails } from "@tutor/core/capabilities/coursePages"
import type { CourseList } from "@tutor/core/capabilities/courses"
import type { CourseId, SkillId } from "@tutor/domain"
import type { CourseBrowserState, CourseCardOptions, CourseResult } from "@tutor/ui/corpus/logic"
import type { RosterCourse } from "@tutor/ui/logic"
import { Option } from "effect"
import { AsyncResult } from "effect/reactivity"

type Own = CourseList["courses"][number]
type Owns = ReadonlyArray<Own>

/** Where an app keeps its screens. */
export interface CourseLinks {
  /** The courses there are to start, and the way to start one of one's own. */
  readonly courses: string
  readonly course: (courseId: CourseId) => string
  /** A session of the course, on one skill's review when it's given. */
  readonly session: (courseId: CourseId, review?: SkillId) => string
  readonly skill: (params: { readonly courseId: CourseId; readonly skillId: SkillId }) => string
  /** The page that offers to start a shared course. */
  readonly start: (courseId: CourseId) => string
}

/** What's due in a course, in words. What's next is in the card's description. */
const progressOf = ({ due }: Own) => (due === 0 ? undefined : due === 1 ? "1 review due" : `${due} reviews due`)

/** The learner's own courses whose title has every word of the query, as the catalogue's search takes one. */
export const ownMatching = (courses: Owns, query: string): Owns => {
  const words = query.toLowerCase().split(/\s+/)
  return courses.filter(({ title }) => words.every((word) => title.toLowerCase().includes(word)))
}

/** What a card says of a shared course. */
type Entry = Pick<CataloguePage["courses"][number], "courseId" | "title" | "description" | "skills" | "sources">

/**
 * The learner's own course that a shared one is: the one they started from it, or the one they published as it. The
 * catalogue doesn't know who's reading, so a published one is told by its id and its title together.
 */
const ownOf = ({ courseId, title }: Pick<Entry, "courseId" | "title">, own: Owns): Own | undefined =>
  own.find(
    (course) =>
      course.courseId === courseId || (course.title === title && course.courseId.slice(0, 51) === ownId(courseId))
  )

export const browserState = <A, E>(
  catalogue: AsyncResult.AsyncResult<A, E>,
  found: ReadonlyArray<CourseResult>
): CourseBrowserState => {
  if (AsyncResult.isInitial(catalogue) || (catalogue.waiting && found.length === 0)) return "loading"
  return found.length === 0 ? "empty" : "ready"
}

/** The learner's own courses, with how far along each is: each opens its map, and its session. */
export const ownRoster = (to: CourseLinks, courses: Owns): ReadonlyArray<RosterCourse> =>
  courses.map(({ courseId, learned, nextSkill, skills, started, title }) => ({
    key: courseId,
    title,
    href: to.course(courseId),
    started,
    skills,
    learned,
    nextSkill: nextSkill?.name ?? null,
    sessionHref: to.session(courseId)
  }))

/** The learner's own courses, as cards that open them. They don't list sources yet, so they count none. */
export const ownCards = (to: CourseLinks, courses: Owns): ReadonlyArray<CourseResult> =>
  courses.map((course) => ({
    key: course.courseId,
    title: course.title,
    description: course.nextSkill === null ? "Every skill is at its level." : `Up next is ${course.nextSkill.name}.`,
    skills: course.skills,
    sources: 0,
    visibility: "private",
    owner: "You",
    progress: progressOf(course),
    href: to.course(course.courseId)
  }))

/** A shared course as a card. One the learner has opens it; one they don't offers to start it. */
const entryCard = (to: CourseLinks, entry: Entry, own: Owns): CourseResult => {
  const mine = ownOf(entry, own)
  return {
    key: entry.courseId,
    title: entry.title,
    description: entry.description,
    skills: entry.skills,
    sources: entry.sources,
    visibility: "public",
    href: mine === undefined ? to.start(entry.courseId) : to.course(mine.courseId)
  }
}

/** The shared courses the browser lists for a query. `hideOwn` leaves out the ones listed above as the learner's. */
export const results = <E>(
  to: CourseLinks,
  catalogue: AsyncResult.AsyncResult<CataloguePage, E>,
  own: Owns,
  { hideOwn = false }: { readonly hideOwn?: boolean } = {}
): ReadonlyArray<CourseResult> =>
  Option.match(AsyncResult.value(catalogue), {
    onNone: () => [],
    onSome: ({ courses }) =>
      courses.filter((entry) => !hideOwn || ownOf(entry, own) === undefined).map((entry) => entryCard(to, entry, own))
  })

type Shared = AsyncResult.AsyncResult<CourseDetails, unknown> | undefined

/** The shared course a link offers has been read. While the link changes, the query still holds the last one's. */
export const isOffered = (shared: Shared, courseId: CourseId): shared is AsyncResult.Success<CourseDetails> =>
  shared !== undefined && AsyncResult.isSuccess(shared) && shared.value.course.courseId === courseId

/** The shared course a link offers to start, as its card. `undefined` until it's read, or when it isn't there. */
export const sharedCard = (
  to: CourseLinks,
  shared: Shared,
  own: Owns,
  courseId: CourseId
): Omit<CourseCardOptions, "layout"> | undefined => {
  if (!isOffered(shared, courseId)) return undefined
  const { course, sources } = shared.value
  const entry = { ...course, skills: course.skills.length, sources: sources.length }
  const { key: _key, ...card } = entryCard(to, entry, own)
  return card
}
