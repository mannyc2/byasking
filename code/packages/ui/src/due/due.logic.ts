import { daysAway } from "@tutor/design-system/options"
import { DateTime } from "effect"

/** When a skill's next review is, in words. Only an overdue one is marked. */
export interface DueOptions {
  /** `null` when nothing is planned. */
  readonly at: DateTime.DateTime | null
  /** The learner's time now, in their zone. */
  readonly now: DateTime.Zoned
}

const said = { overdue: "Overdue", now: "Due now", today: "Due today", none: "No review planned" } as const

/** A review some days off is drawn as its day, and any other as these words. */
export type Due =
  | { readonly _tag: "Later"; readonly at: DateTime.DateTime }
  | { readonly _tag: "Said"; readonly state: keyof typeof said; readonly words: string }

const saying = (state: keyof typeof said): Due => ({ _tag: "Said", state, words: said[state] })

export const dueOf = ({ at, now }: DueOptions): Due => {
  if (at === null) return saying("none")
  const days = daysAway({ at, now })
  if (days > 0) return { _tag: "Later", at }
  if (days < 0) return saying("overdue")
  return saying(DateTime.toEpochMillis(at) <= DateTime.toEpochMillis(now) ? "now" : "today")
}
