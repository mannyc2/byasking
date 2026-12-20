/** The first screen: what's due, the one thing to do about it, and the courses. */
import { daysAway, timeWords } from "@tutor/design-system/options"
import type { Agent, Level } from "@tutor/domain"
import type { DateTime } from "effect"
import type { AgentActivityOptions } from "../agent-activity/agent-activity.logic.ts"
import type { DataListRow } from "../data-list/data-list.logic.ts"
import type { EmptyStateOptions } from "../page/page.logic.ts"
import { agentInside } from "../provenance/provenance.logic.ts"

export interface TodayReview {
  readonly key: string
  /** The skill: "Recollection". */
  readonly skill: string
  /** The course it's in. */
  readonly course: string
  readonly level: Level
  readonly at: DateTime.DateTime
}

export interface TodayReviews {
  /** How many are due, which may be more than are shown. */
  readonly due: number
  /** How many of those were due before today. */
  readonly overdue: number
  /** The oldest few. The screen shows three. */
  readonly oldest: ReadonlyArray<TodayReview>
  /** When the next one comes. `null` when none is planned, as before the first check. */
  readonly next: DateTime.DateTime | null
}

export interface TodayCourse {
  readonly key: string
  readonly title: string
  readonly href: string
  /** The skill to teach next, or `null` once they're all taught. */
  readonly nextSkill: string | null
}

export interface TodayScreenOptions<M> {
  /** The learner's time now, in their zone. */
  readonly now: DateTime.Zoned
  readonly teaching: ReadonlyArray<AgentActivityOptions>
  readonly reviews: TodayReviews
  /** The last one taught first, since that's the one Resume goes on with. */
  readonly courses: ReadonlyArray<TodayCourse>
  /** The agent connected last, or `null` with none. Left out while nobody knows. */
  readonly agent?: Agent | null | undefined
  /** Starts the reviews, or goes on with the first course. */
  readonly onStart: M
  readonly onConnect: M
}

const SHOWN = 3

/** The day in a sentence: "later today", "on Thursday", "on 12 January". */
const dayInside = (at: DateTime.DateTime, now: DateTime.Zoned): string => {
  const days = daysAway({ at, now })
  if (days <= 0) return "later today"
  return days === 1 ? "tomorrow" : `on ${timeWords({ at, now, form: "day" })}`
}

/** What's due, as the screen says it first. */
export const reviewWords = (
  { due, next, overdue }: TodayReviews,
  now: DateTime.Zoned
): { readonly title: string; readonly body?: string } => {
  if (due > 0) {
    const all = due === 1 ? "1 review is" : `${due} reviews are`
    if (overdue >= due) return { title: `${all} overdue` }
    return { title: overdue > 0 ? `${all} due, ${overdue} of them overdue` : `${all} due` }
  }
  return next === null
    ? { title: "Nothing to review yet", body: "Reviews are planned as you learn." }
    : { title: "Nothing is due", body: `Your next review is ${dayInside(next, now)}.` }
}

/** The one main button. It names the course only when there are others it could mean. */
export const startLabel = <M>({ courses, reviews }: TodayScreenOptions<M>): string => {
  if (reviews.due > 0) return "Start review"
  if (reviews.next === null) return "Start learning"
  return courses.length > 1 ? `Resume ${courses[0]?.title ?? ""}` : "Resume"
}

export const shownReviews = ({ oldest }: TodayReviews): ReadonlyArray<TodayReview> => oldest.slice(0, SHOWN)

export const courseRow = ({ href, key, nextSkill, title }: TodayCourse): DataListRow<never> => ({
  key,
  title,
  href,
  detail: nextSkill === null ? "Every skill is taught" : `Next: ${nextSkill}`
})

/** In place of everything else, for someone with no course yet. */
export const firstCourse = <M>({ agent, onConnect }: TodayScreenOptions<M>): EmptyStateOptions<M> => {
  const title = "Start your first course"
  return agent === null
    ? {
        title,
        body: "You learn with an agent you already use, such as Claude Code. Connect it, then tell it what you want to learn.",
        action: { label: "Connect an agent", emphasis: "primary", onPress: onConnect }
      }
    : {
        title,
        body: `Tell ${agentInside(agent ?? "other")} what you want to learn. The course shows here once it's made.`
      }
}
