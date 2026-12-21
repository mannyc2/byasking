import type { CourseList } from "@tutor/core/capabilities/courses"
import type { DueReview, DueReviews } from "@tutor/core/views"
import { daysAway } from "@tutor/design-system/options"
import type { CourseId } from "@tutor/domain"
import type { TodayReview, TodayReviews, TodayScreenOptions } from "@tutor/ui/logic"
import type { DateTime } from "effect"
import { AppRoute } from "../routes.ts"
import type { Agents } from "../services/Account.ts"
import { MOST_DUE } from "../services/queries.ts"

/** The course the main button opens: the one with the oldest review due, or the last one taught. */
export const startsOn = ({ courses }: CourseList, { dueNow }: DueReviews): CourseId | undefined =>
  dueNow[0]?.courseId ?? courses[0]?.courseId

/** One answer holds up to 100 due reviews, and the courses count them all. */
export const reviewsOf = (
  { courses }: CourseList,
  { dueLaterToday, dueNow, nextDueAt }: DueReviews,
  now: DateTime.Zoned
): TodayReviews => {
  const titles = new Map(courses.map(({ courseId, title }) => [courseId, title]))
  const review = ({ courseId, dueAt, level, name, skillId }: DueReview): TodayReview => ({
    key: `${courseId}:${skillId}`,
    skill: name,
    course: titles.get(courseId) ?? "",
    level,
    at: dueAt
  })
  const overdue = dueNow.filter(({ dueAt }) => daysAway({ at: dueAt, now }) < 0).length
  // The two answers come apart, so the courses' count can be the older one and miss a review that is listed.
  const due = Math.max(
    dueNow.length,
    courses.reduce((sum, { due }) => sum + due, 0)
  )
  return {
    due,
    // With every listed review overdue, the ones that didn't fit may be too, so it gives no number.
    overdue: overdue === MOST_DUE && due > MOST_DUE ? 0 : overdue,
    oldest: dueNow.map(review),
    next: nextDueAt,
    laterToday: dueLaterToday.map(review)
  }
}

/** What the screen shows. `agents` is left out while nobody knows who is connected. */
export const screenOptions = <const M>(
  {
    agents,
    courses: list,
    due,
    now
  }: {
    readonly now: DateTime.Zoned
    readonly courses: CourseList
    readonly due: DueReviews
    readonly agents: Agents | undefined
  },
  on: Pick<TodayScreenOptions<M>, "onStart" | "onConnect" | "desk">
): TodayScreenOptions<M> => ({
  ...on,
  now,
  teaching: list.courses.flatMap(({ activeAgent, courseId, title }) =>
    activeAgent === null
      ? []
      : [{ agent: activeAgent, course: title, href: AppRoute.Session.href({ params: { courseId } }) }]
  ),
  reviews: reviewsOf(list, due, now),
  courses: list.courses.map(({ courseId, due: dueHere, nextSkill, skills, title }) => ({
    key: courseId,
    title,
    href: AppRoute.Course.href({ params: { courseId } }),
    nextSkill: nextSkill?.name ?? null,
    skills,
    due: dueHere,
    nextSkillLevel: nextSkill?.level,
    sessionHref: AppRoute.Session.href({ params: { courseId } })
  })),
  agent: agents === undefined ? undefined : (agents.agents[0] ?? null)
})
