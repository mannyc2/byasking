import type { Kit } from "../kit/kit.ts"
import { dueOf, type DueOptions } from "./due.logic.ts"

export const Due = <M>(Ui: Kit<M>, o: DueOptions) => {
  const due = dueOf(o)
  if (due._tag === "Later") {
    return Ui.Time({ at: due.at, now: o.now, form: "day", role: "small", tone: "muted", nowrap: true })
  }
  const { state, words } = due
  const waiting = state === "overdue" || state === "now"
  if (waiting && Ui.surface !== "tui") return Ui.Badge({ label: words, tone: "due" })
  const tone = waiting ? "default" : state === "none" ? "muted" : "quiet"
  return Ui.Span({ role: "small", tone, nowrap: true }).children(
    state === "overdue" ? Ui.Mark({ state: "attention" }).children(words) : words
  )
}
