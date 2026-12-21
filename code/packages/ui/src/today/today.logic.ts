/** The first screen: what's due, the one thing to do about it, and the courses. */
import { daysAway, timeWords } from "@tutor/design-system/options"
import type { Agent, Level } from "@tutor/domain"
import { DateTime } from "effect"
import type { AgentActivityOptions } from "../agent-activity/agent-activity.logic.ts"
import { isRosterCourse, type RosterCourse } from "../course-roster/course-roster.logic.ts"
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
  /** The ones coming due later today, soonest first. */
  readonly laterToday?: ReadonlyArray<TodayReview> | undefined
}

export interface TodayCourse {
  readonly key: string
  readonly title: string
  readonly href: string
  /** The skill to teach next, or `null` once they're all taught. */
  readonly nextSkill: string | null
  /** With these two, the courses are drawn as a roster that says how big each is and what's due in it. */
  readonly skills?: number | undefined
  readonly due?: number | undefined
  /** Where the learner is in the next skill. */
  readonly nextSkillLevel?: Level | undefined
  /** The course's session. */
  readonly sessionHref?: string | undefined
}

/** The desk beside the main button: what's due now, and what comes due later today. */
export type DeskTab = "now" | "later"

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
  /**
   * Which of the desk's lists is open, where it has both. The page owns it, so it keeps its place. `key` names its tabs:
   * stable, and unique in the component that draws the screen.
   */
  readonly desk?: { readonly key: string; readonly tab: DeskTab; readonly onPick: (tab: DeskTab) => M } | undefined
}

const SHOWN = 3

/** The day in a sentence: "now", "later today", "tomorrow", "on Thursday", "on 12 January". */
export const dayInside = (at: DateTime.DateTime, now: DateTime.Zoned): string => {
  if (DateTime.toEpochMillis(at) <= DateTime.toEpochMillis(now)) return "now"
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

/** The soonest few of later today, as many as the oldest due. */
export const shownLater = ({ laterToday = [] }: TodayReviews): ReadonlyArray<TodayReview> => laterToday.slice(0, SHOWN)

/** The sentence under the heading while something is due: which one the main button starts on. */
export const firstUpWords = ({ due, oldest }: TodayReviews): string | undefined => {
  const first = oldest[0]
  if (due === 0 || first === undefined) return undefined
  return first.course === "" ? `First up is ${first.skill}.` : `First up is ${first.skill}, in ${first.course}.`
}

export const DESK_TABS: ReadonlyArray<{ readonly value: DeskTab; readonly label: string }> = [
  { value: "now", label: "Due now" },
  { value: "later", label: "Later today" }
]

/** What each of the desk's lists is called, for screen readers. */
export const deskLabels: Record<DeskTab, string> = {
  now: "The oldest reviews due",
  later: "Reviews due later today"
}

/**
 * The desk's lists that have something in them. With both, the page picks one with tabs. Without the page's say, it
 * shows what's due now.
 */
export const deskLists = <M>({ desk, reviews }: TodayScreenOptions<M>): ReadonlyArray<DeskTab> => {
  const lists = DESK_TABS.map(({ value }) => value).filter((tab) =>
    tab === "now" ? shownReviews(reviews).length > 0 : shownLater(reviews).length > 0
  )
  return lists.length > 1 && desk === undefined ? ["now"] : lists
}

export const courseRow = ({ href, key, nextSkill, title }: TodayCourse): DataListRow<never> => ({
  key,
  title,
  href,
  detail: nextSkill === null ? "Every skill is taught" : `Next: ${nextSkill}`
})

/** The courses as a roster, once every one of them has its counts. Until then they're a plain list. */
export const rosterOf = (courses: ReadonlyArray<TodayCourse>): ReadonlyArray<RosterCourse> | undefined =>
  courses.every(isRosterCourse) ? courses.filter(isRosterCourse) : undefined

/**
 * In place of everything else, for someone with no course yet. It sits right
 * under the page's heading, so its own is the next level down. While nobody
 * knows yet whether an agent is connected, it says only what's true either way.
 */
export const firstCourse = <M>({ agent, onConnect }: TodayScreenOptions<M>): EmptyStateOptions<M> => {
  const title = "Start your first course"
  if (agent === undefined) {
    return { title, level: 2, body: "You learn with an agent you already use. The course shows here once it's made." }
  }
  return agent === null
    ? {
        title,
        level: 2,
        body: "You learn with an agent you already use, such as Claude Code. Connect it, then tell it what you want to learn.",
        action: { label: "Connect an agent", emphasis: "primary", onPress: onConnect }
      }
    : {
        title,
        level: 2,
        body: `Tell ${agentInside(agent)} what you want to learn. The course shows here once it's made.`
      }
}

/** Keys for the agents teaching now: one agent can teach two courses, and two agents can share a session's page. */
export const teachingKey = ({ agent, href }: AgentActivityOptions, index: number): string => `${index}:${agent}:${href}`

/** What the due reviews are called, as a region of the page. */
export const REVIEWS_LABEL = "Due reviews"
