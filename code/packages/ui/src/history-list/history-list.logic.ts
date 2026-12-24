/** Every session across courses, newest first, a day at a time, with how each skill in it went. */
import { daysAway, type PressableOptions } from "@tutor/design-system/options"
import type { Agent, Outcome } from "@tutor/domain"
import { DateTime } from "effect"
import { moreButton } from "../data-list/data-list.logic.ts"
import { type CheckLook, gradeLook } from "../evidence-list/evidence-list.logic.ts"
import type { EmptyStateOptions } from "../page/page.logic.ts"
import { agentNames } from "../provenance/provenance.logic.ts"
import { counted } from "../words.logic.ts"

export interface HistorySkill {
  /** Stable, and unique in its session. */
  readonly key: string
  readonly name: string
  /** Its own page, with every check and a way to change a grade. */
  readonly href: string
  readonly outcomes: ReadonlyArray<Outcome>
  /** Grades taken back since. */
  readonly removed: number
}

export interface HistorySession {
  /** Stable, and unique in the list. */
  readonly key: string
  readonly course: string
  readonly agent: Agent
  /** When it started. */
  readonly at: DateTime.DateTime
  readonly minutes: number
  readonly skills: ReadonlyArray<HistorySkill>
}

export type HistoryState =
  | { readonly _tag: "Loading" }
  /** Nothing to show. `filtered` when the filters hid everything there is. */
  | { readonly _tag: "Empty"; readonly filtered: boolean }
  | { readonly _tag: "Ready"; readonly sessions: ReadonlyArray<HistorySession> }
  /** What's here stays while the next page comes. */
  | { readonly _tag: "LoadingMore"; readonly sessions: ReadonlyArray<HistorySession> }

export interface HistoryListOptions<M> {
  /** What it lists, for screen readers: "Your history". */
  readonly label: string
  /** The learner's time now, in their zone. */
  readonly now: DateTime.Zoned
  readonly state: HistoryState
  /** More on request, so the page has an end. */
  readonly more?: { readonly count: number; readonly onMore: M } | undefined
  /** Only while filters hide everything. */
  readonly onClearFilters?: M
}

export interface HistoryDay {
  /** Days from today on the learner's calendar: 0 today, -1 yesterday. Also its key. */
  readonly days: number
  /** Any moment in the day, for its heading. */
  readonly at: DateTime.DateTime
  readonly sessions: ReadonlyArray<HistorySession>
}

/** The sessions a day each, by the learner's own calendar. The newest day first, and the newest first in each. */
export const historyDays = (
  sessions: ReadonlyArray<HistorySession>,
  now: DateTime.Zoned
): ReadonlyArray<HistoryDay> => {
  const newest = [...sessions].sort((a, b) => DateTime.toEpochMillis(b.at) - DateTime.toEpochMillis(a.at))
  const days: Array<HistoryDay & { readonly sessions: Array<HistorySession> }> = []
  for (const session of newest) {
    const day = daysAway({ at: session.at, now })
    const last = days.at(-1)
    if (last !== undefined && last.days === day) last.sessions.push(session)
    else days.push({ days: day, at: session.at, sessions: [session] })
  }
  return days
}

/** Who taught and for how long: "Claude Code taught for 25 minutes". */
export const sessionWords = ({ agent, minutes }: Pick<HistorySession, "agent" | "minutes">) =>
  `${agentNames[agent]} taught for ${counted(minutes, "minute")}`

/** How a skill went, a grade each with how many: "2 correct", "1 wrong". A lone answer needs no count. */
export const skillGrades = ({
  outcomes,
  removed
}: Pick<HistorySkill, "outcomes" | "removed">): ReadonlyArray<CheckLook["grade"]> => {
  const alone = outcomes.length + removed === 1
  const grades = (["correct", "partial", "wrong"] as const).flatMap((outcome) => {
    const count = outcomes.filter((one) => one === outcome).length
    if (count === 0) return []
    const { signal, words } = gradeLook(outcome)
    return [{ signal, words: alone ? words : `${count} ${words.toLowerCase()}` }]
  })
  return removed === 0 ? grades : [...grades, { signal: undefined, words: alone ? "Removed" : `${removed} removed` }]
}

export const historyEmpty = <M>({
  onClearFilters,
  state
}: Pick<HistoryListOptions<M>, "state" | "onClearFilters">): EmptyStateOptions<M> =>
  state._tag === "Empty" && state.filtered
    ? {
        title: "Nothing matches these filters",
        body: "Clear them to see everything again.",
        action: onClearFilters === undefined ? undefined : { label: "Clear filters", onPress: onClearFilters }
      }
    : {
        title: "Nothing here yet",
        body: "Your sessions show here, a day at a time, once you start learning."
      }

/** The button at the foot, while there are more to show. */
export const historyMore = <M>(o: Pick<HistoryListOptions<M>, "state" | "more">): PressableOptions<M> | undefined =>
  o.more === undefined ? undefined : moreButton({ ...o.more, loading: o.state._tag === "LoadingMore" })
