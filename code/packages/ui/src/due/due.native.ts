import type { Native } from "@effect/ui-native"
import { Mark, Span, Time } from "@tutor/design-system/native"
import { type DueOptions, dueOf } from "./due.logic.ts"

export const Due = <M>(h: Native.Tags<M>, o: DueOptions) => {
  const due = dueOf(o)
  if (due._tag === "Later")
    return Time(h, { at: due.at, now: o.now, form: "day", role: "small", tone: "muted", nowrap: true })
  const { state, words } = due
  const tone = state === "none" ? "muted" : state === "today" ? "quiet" : "default"
  return Span(h, { role: "small", tone, nowrap: true }).children(
    state === "overdue" ? Mark(h, { state: "attention" }).children(words) : words
  )
}
