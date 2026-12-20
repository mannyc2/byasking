import type { OpenTui } from "@effect/ui-opentui"
import { Mark, Text, Time } from "@tutor/design-system/tui"
import { type DueOptions, dueOf } from "./due.logic.ts"

export const Due = <M>(h: OpenTui.Tags<M>, o: DueOptions) => {
  const due = dueOf(o)
  if (due._tag === "Later") return Time(h, { at: due.at, now: o.now, form: "day", tone: "muted", nowrap: true })
  const { state, words } = due
  const tone = state === "none" ? "muted" : state === "today" ? "quiet" : "default"
  return Text(h, { tone, nowrap: true }).children(
    state === "overdue" ? Mark(h, { state: "attention" }).children(words) : words
  )
}
