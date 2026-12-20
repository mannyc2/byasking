import type { OpenTui } from "@effect/ui-opentui"
import { timeWords } from "@tutor/design-system/options"
import { Heading, NavLink, Pressable, Row, Stack, Text, Time } from "@tutor/design-system/tui"
import { DataList } from "../data-list/data-list.tui.ts"
import { CheckItem, listRow } from "../evidence-list/evidence-list.tui.ts"
import { EmptyState } from "../page/page.tui.ts"
import {
  historyDays,
  historyEmpty,
  type HistoryListOptions,
  historyMore,
  type HistorySession,
  sessionWords
} from "./history-list.logic.ts"

/** A session, with its time and a way to watch it again. */
const SessionRow = <M>(h: OpenTui.Tags<M>, o: HistoryListOptions<M>, session: HistorySession) =>
  listRow(h)
    .key(`session:${session.key}`)
    .children(
      Row(h, { gap: 4, align: "start", justify: "between" }).children(
        Stack(h)
          .style({ flexShrink: 1 })
          .children(
            Text(h, { role: "label" }).children(session.course),
            Text(h, { tone: "muted" }).children(sessionWords(session))
          ),
        Row(h, { gap: 3 })
          .style({ flexShrink: 0 })
          .children(
            Time(h, { at: session.at, now: o.now, form: "clock", tone: "muted", nowrap: true }),
            NavLink(h, { key: `replay:${session.key}`, label: "Replay", href: session.replay, icon: "replay" })
          )
      )
    )

/** Checks and sessions a day at a time, newest first. A check is drawn as it is in a skill's list. */
export const HistoryList = <M>(h: OpenTui.Tags<M>, o: HistoryListOptions<M>) => {
  switch (o.state._tag) {
    case "Loading":
      return DataList(h, { label: o.label, loading: true }, [])
    case "Empty":
      return EmptyState(h, historyEmpty(o))
    default: {
      const more = historyMore(o)
      return Stack(h, { gap: 4 }).children(
        historyDays(o.state.entries, o.now).map((day) =>
          Stack(h)
            .key(`day:${day.days}`)
            .children(
              Heading(h, 3).children(timeWords({ at: day.at, now: o.now, form: "day" })),
              day.entries.map((entry) =>
                entry._tag === "Check"
                  ? CheckItem(h, { ...o, scope: "history" }, entry.check)
                  : SessionRow(h, o, entry.session)
              )
            )
        ),
        more !== undefined && Pressable(h, more)
      )
    }
  }
}
