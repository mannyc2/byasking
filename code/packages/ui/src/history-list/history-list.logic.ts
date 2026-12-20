/** Every check and session across courses, newest first, a day at a time. */
import { daysAway, type PressableOptions } from "@tutor/design-system/options"
import type { Agent } from "@tutor/domain"
import { DateTime } from "effect"
import { moreButton } from "../data-list/data-list.logic.ts"
import type { CheckControls, EvidenceCheck } from "../evidence-list/evidence-list.logic.ts"
import type { EmptyStateOptions } from "../page/page.logic.ts"
import { agentNames } from "../provenance/provenance.logic.ts"

export interface HistorySession {
  /** Stable, and unique in the list. */
  readonly key: string
  readonly course: string
  readonly agent: Agent
  /** When it started. */
  readonly at: DateTime.DateTime
  readonly minutes: number
  /** How many skills it taught or checked. */
  readonly skills: number
  /** The session page, opened in its replay. */
  readonly replay: string
}

export type HistoryEntry =
  | { readonly _tag: "Check"; readonly check: EvidenceCheck }
  | { readonly _tag: "Session"; readonly session: HistorySession }

export type HistoryState =
  | { readonly _tag: "Loading" }
  /** Nothing to show. `filtered` when the filters hid everything there is. */
  | { readonly _tag: "Empty"; readonly filtered: boolean }
  | { readonly _tag: "Ready"; readonly entries: ReadonlyArray<HistoryEntry> }
  /** What's here stays while the next page comes. */
  | { readonly _tag: "LoadingMore"; readonly entries: ReadonlyArray<HistoryEntry> }

export interface HistoryListOptions<M> extends CheckControls<M> {
  /** What it lists, for screen readers: "Your history". */
  readonly label: string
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
  readonly entries: ReadonlyArray<HistoryEntry>
}

const entryAt = (entry: HistoryEntry): DateTime.DateTime => (entry._tag === "Check" ? entry.check.at : entry.session.at)

/** The entries a day each, by the learner's own calendar. The newest day first, and the newest first in each. */
export const historyDays = (entries: ReadonlyArray<HistoryEntry>, now: DateTime.Zoned): ReadonlyArray<HistoryDay> => {
  const newest = [...entries].sort((a, b) => DateTime.toEpochMillis(entryAt(b)) - DateTime.toEpochMillis(entryAt(a)))
  const days: Array<{ readonly days: number; readonly at: DateTime.DateTime; readonly entries: Array<HistoryEntry> }> =
    []
  for (const entry of newest) {
    const at = entryAt(entry)
    const day = daysAway({ at, now })
    const last = days.at(-1)
    if (last !== undefined && last.days === day) last.entries.push(entry)
    else days.push({ days: day, at, entries: [entry] })
  }
  return days
}

/** One line for a session: "Claude Code taught 3 skills in 25 minutes". */
export const sessionWords = ({ agent, minutes, skills }: Pick<HistorySession, "agent" | "minutes" | "skills">) =>
  `${agentNames[agent]} taught ${skills === 1 ? "1 skill" : `${skills} skills`} in ${minutes === 1 ? "1 minute" : `${minutes} minutes`}`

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
        body: "Your checks and sessions show here, a day at a time, once you start learning."
      }

/** The button at the foot, while there are more to show. */
export const historyMore = <M>(o: Pick<HistoryListOptions<M>, "state" | "more">): PressableOptions<M> | undefined =>
  o.more === undefined ? undefined : moreButton({ ...o.more, loading: o.state._tag === "LoadingMore" })
