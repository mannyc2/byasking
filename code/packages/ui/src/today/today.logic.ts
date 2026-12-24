/**
 * The first screen: what's due, in a sentence and then by name, each with its own way to review it. Under that, how far
 * along each course is.
 */
import { daysAway, timeWords } from "@tutor/design-system/options"
import type { Agent, Level } from "@tutor/domain"
import { DateTime } from "effect"
import type { AgentTeaching } from "../agent-activity/agent-activity.logic.ts"
import type { RosterCourse } from "../course-roster/course-roster.logic.ts"
import type { DataListOptions, DataListRow } from "../data-list/data-list.logic.ts"
import type { EmptyStateOptions } from "../page/page.logic.ts"
import { agentInside } from "../provenance/provenance.logic.ts"
import { reviewsDue } from "../words.logic.ts"

export interface TodayReview {
  readonly key: string
  /** The skill: "Recollection". */
  readonly skill: string
  /** The course it's in. */
  readonly course: string
  readonly level: Level
  readonly at: DateTime.DateTime
  /** Where it's reviewed. Left out for one that isn't due yet. */
  readonly href?: string | undefined
}

export interface TodayReviews {
  /** How many are due, which may be more than are shown. */
  readonly due: number
  /** How many of those were due before today. */
  readonly overdue: number
  /** The ones due, oldest first. */
  readonly oldest: ReadonlyArray<TodayReview>
  /** When the next one comes. `null` when none is planned, as before the first check. */
  readonly next: DateTime.DateTime | null
  /** The ones coming due later today, soonest first. */
  readonly laterToday?: ReadonlyArray<TodayReview> | undefined
}

export interface TodayCourse {
  readonly key: string
  readonly title: string
  readonly href: string
  /** The skill to teach next, or `null` once they're all taught. */
  readonly nextSkill: string | null
  /** Whether any of it has been taught. Once every course says how far along it is, the begun ones come first, apart. */
  readonly started?: boolean | undefined
  readonly skills?: number | undefined
  /** How many of the skills are learned. */
  readonly learned?: number | undefined
  /** The course's session. */
  readonly sessionHref?: string | undefined
}

export interface TodayScreenOptions<M> {
  /** The learner's time now, in their zone. */
  readonly now: DateTime.Zoned
  /** The courses an agent is teaching now. */
  readonly teaching: ReadonlyArray<AgentTeaching>
  readonly reviews: TodayReviews
  /** The last one taught first, since that's the one Resume goes on with. */
  readonly courses: ReadonlyArray<TodayCourse>
  /** The agent connected last, or `null` with none. Left out while nobody knows. */
  readonly agent?: Agent | null | undefined
  /** Every review is listed, and not only the first few. */
  readonly all?: boolean | undefined
  readonly onShowAll: M
  readonly onConnect: M
  /** Where a first course is chosen or asked for. */
  readonly coursesHref: string
}

/** What the list of reviews is, for screen readers. */
export const REVIEWS_LABEL = "Reviews to do"

/** As many as are listed until the learner asks for the rest. */
const LISTED = 5

const isPast = (at: DateTime.DateTime, now: DateTime.Zoned) => DateTime.toEpochMillis(at) <= DateTime.toEpochMillis(now)

/** The day in a sentence: "now", "later today", "tomorrow", "on Thursday", "on 12 January". */
export const dayInside = (at: DateTime.DateTime, now: DateTime.Zoned): string => {
  if (isPast(at, now)) return "now"
  const days = daysAway({ at, now })
  if (days <= 0) return "later today"
  return days === 1 ? "tomorrow" : `on ${timeWords({ at, now, form: "day" })}`
}

/** What's due, counted. */
export const reviewWords = (
  { due, next, overdue }: TodayReviews,
  now: DateTime.Zoned
): { readonly title: string; readonly body?: string } => {
  if (due > 0) return { title: reviewsDue({ due, overdue }) }
  return next === null
    ? { title: "Nothing to review yet", body: "Reviews are planned as you learn." }
    : { title: "Nothing is due", body: `Your next review is ${dayInside(next, now)}.` }
}

/** The reviews by name: the due ones, oldest first, then the ones that come due later today, soonest first. */
const everyReview = ({ due, laterToday = [], oldest }: TodayReviews): ReadonlyArray<TodayReview> => [
  ...(due > 0 ? oldest : []),
  ...laterToday
]

export const listedReviews = <M>({
  all = false,
  reviews
}: Pick<TodayScreenOptions<M>, "all" | "reviews">): ReadonlyArray<TodayReview> => {
  const every = everyReview(reviews)
  return all ? every : every.slice(0, LISTED)
}

/** The list the reviews are in, with a button for the ones it leaves out. */
export const reviewList = <M>({
  all = false,
  onShowAll,
  reviews
}: Pick<TodayScreenOptions<M>, "all" | "onShowAll" | "reviews">): DataListOptions<M> => {
  const count = everyReview(reviews).length - LISTED
  return { label: REVIEWS_LABEL, more: all || count <= 0 ? undefined : { count, onMore: onShowAll } }
}

/** A review as a row. One that's due is reviewed from it, and one that isn't only says when it comes. */
export const reviewRow = ({ course, href, key, skill }: TodayReview): DataListRow<never> => ({
  key,
  title: skill,
  detail: course,
  ...(href === undefined ? {} : { go: { label: "Review", name: `Review ${skill}`, href } })
})

/** Beside a review, under a heading that already says they're due: how long it has waited, or the time it comes. */
export const reviewWhen = ({ at }: TodayReview, now: DateTime.Zoned): string => {
  if (!isPast(at, now)) return `At ${timeWords({ at, now, form: "clock" })}`
  const days = daysAway({ at, now })
  if (days >= 0) return "Now"
  return days === -1 ? "Since yesterday" : `Since ${timeWords({ at, now, form: "day" })}`
}

export const courseRow = ({ href, key, nextSkill, title }: TodayCourse): DataListRow<never> => ({
  key,
  title,
  href,
  detail: nextSkill === null ? "Every skill is taught" : `Next: ${nextSkill}`
})

const isRosterCourse = (course: TodayCourse): course is TodayCourse & RosterCourse =>
  course.started !== undefined && course.skills !== undefined && course.learned !== undefined

/** The courses as a roster, once every one of them says how far along it is. Until then they're a plain list. */
export const rosterOf = (courses: ReadonlyArray<TodayCourse>): ReadonlyArray<RosterCourse> | undefined =>
  courses.every(isRosterCourse) ? courses.filter(isRosterCourse) : undefined

/** What heads the courses to go on with, and the ones not begun. */
export const BEGUN_LABEL = "Keep going"
export const FRESH_LABEL = "Not started yet"

/**
 * In place of everything else, for someone with no course yet. It sits right
 * under the page's heading, so its own is the next level down. A course starts
 * here with nothing set up, and an agent of one's own is the other way in.
 * While nobody knows yet whether one is connected, it isn't mentioned.
 */
export const firstCourse = <M>({ agent, coursesHref, onConnect }: TodayScreenOptions<M>): EmptyStateOptions<M> => {
  const start = "Say what you want to learn, or pick a course that's ready."
  const base = {
    title: "Start your first course",
    level: 2,
    body: start,
    link: { label: "Choose a course", href: coursesHref }
  } as const
  if (agent === undefined) return base
  return agent === null
    ? {
        ...base,
        body: `${start} If you use an agent such as Claude Code, connect it and it can teach you too.`,
        action: { label: "Connect an agent", onPress: onConnect }
      }
    : { ...base, body: `${start} You can also tell ${agentInside(agent)}, and the course shows here once it's made.` }
}
