import type { CourseList } from "@tutor/core/capabilities/courses"
import type { CourseId } from "@tutor/domain"
import type { CourseBrowserState, CourseCardOptions, CourseResult } from "@tutor/ui/corpus/logic"
import type { RosterCourse } from "@tutor/ui/logic"
import { AsyncResult } from "effect/reactivity"
import { AppRoute } from "../routes.ts"
import type { CatalogueEntry } from "./catalogue.ts"
import { isNotThereYet } from "./settings/common.ts"

type Own = CourseList["courses"][number]

/** What's due in a course, or what's next, in words. */
const progressOf = ({ due, nextSkill }: Own) => {
  if (due > 0) return due === 1 ? "1 review due" : `${due} reviews due`
  return nextSkill === null ? undefined : `Next: ${nextSkill.name}`
}

/** The learner's own courses, as cards that open them. They don't list sources yet, so they count none. */
export const ownCards = (courses: ReadonlyArray<Own>): ReadonlyArray<CourseResult> =>
  courses.map((course) => ({
    key: course.courseId,
    title: course.title,
    description: course.nextSkill === null ? "Every skill is at its level." : `Up next is ${course.nextSkill.name}.`,
    skills: course.skills,
    sources: 0,
    visibility: "private",
    owner: "You",
    progress: progressOf(course),
    href: AppRoute.Course.href({ params: { courseId: course.courseId } })
  }))

/** The learner's own courses as roster rows: each opens its map, its session and the studio. */
export const ownRoster = (courses: ReadonlyArray<Own>): ReadonlyArray<RosterCourse> =>
  courses.map(({ courseId, due, nextSkill, skills, title }) => ({
    key: courseId,
    title,
    href: AppRoute.Course.href({ params: { courseId } }),
    skills,
    due,
    nextSkill: nextSkill?.name ?? null,
    nextSkillLevel: nextSkill?.level,
    sessionHref: AppRoute.Session.href({ params: { courseId } }),
    studioHref: AppRoute.StudioCourse.href({ params: { courseId } })
  }))

/** A shared course as a card. One the learner has opens it; one they don't offers to start it. */
const entryCard = (entry: CatalogueEntry, own: ReadonlyArray<Own>): CourseResult => {
  const mine = own.some(({ courseId }) => courseId === entry.courseId)
  return {
    key: entry.courseId,
    title: entry.title,
    description: entry.description,
    skills: entry.skills,
    sources: entry.sources,
    visibility: "public",
    href: mine
      ? AppRoute.Course.href({ params: { courseId: entry.courseId } })
      : AppRoute.Courses.href({ search: { start: entry.courseId } })
  }
}

/**
 * Until the catalogue is on the server, a search looks through the learner's own courses. With nothing typed it
 * finds nothing, since they're listed above it already.
 */
const ownMatching = (own: ReadonlyArray<Own>, query: string) => {
  const words = query
    .toLowerCase()
    .split(/\s+/)
    .filter((word) => word !== "")
  if (words.length === 0) return []
  return ownCards(own.filter(({ title }) => words.every((word) => title.toLowerCase().includes(word))))
}

/** What the browser lists for a query. */
export const results = <E>(
  catalogue: AsyncResult.AsyncResult<{ readonly courses: ReadonlyArray<CatalogueEntry> }, E>,
  own: ReadonlyArray<Own>,
  query: string
): ReadonlyArray<CourseResult> => {
  if (AsyncResult.isSuccess(catalogue)) return catalogue.value.courses.map((entry) => entryCard(entry, own))
  return AsyncResult.isFailure(catalogue) && isNotThereYet(catalogue.cause) ? ownMatching(own, query) : []
}

export const browserState = <A, E>(
  catalogue: AsyncResult.AsyncResult<A, E>,
  found: ReadonlyArray<CourseResult>
): CourseBrowserState => {
  if (AsyncResult.isInitial(catalogue) || (catalogue.waiting && found.length === 0)) return "loading"
  return found.length === 0 ? "empty" : "ready"
}

/** The shared course a link offers to start, as its card. `undefined` until it's read, or when it isn't there. */
export const sharedCard = <E>(
  shared: AsyncResult.AsyncResult<CatalogueEntry, E> | undefined,
  own: ReadonlyArray<Own>,
  courseId: CourseId
): Omit<CourseCardOptions, "layout"> | undefined => {
  if (shared === undefined || !AsyncResult.isSuccess(shared) || shared.value.courseId !== courseId) return undefined
  const { key: _key, ...card } = entryCard(shared.value, own)
  return card
}
