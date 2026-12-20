import type { Native } from "@effect/ui-native"
import { timeWords } from "@tutor/design-system/options"
import { Heading, NavLink, Pressable, Row, Stack, Text, Time } from "@tutor/design-system/native"
import { color } from "@tutor/design-system/native/theme"
import { DataList } from "../data-list/data-list.native.ts"
import { CheckItem, listRow } from "../evidence-list/evidence-list.native.ts"
import { EmptyState } from "../page/page.native.ts"
import {
  historyDays,
  historyEmpty,
  type HistoryListOptions,
  historyMore,
  type HistorySession,
  sessionWords
} from "./history-list.logic.ts"

/** A session in one line, with its time and a way to watch it again. */
const SessionRow = <M>(h: Native.Tags<M>, o: HistoryListOptions<M>, session: HistorySession) =>
  listRow(h)
    .key(`session:${session.key}`)
    .children(
      Row(h, { gap: 3, justify: "between", wrap: true }).children(
        Stack(h, { gap: 0 })
          .style({ flexShrink: 1 })
          .children(
            Text(h, { role: "label" }).children(session.course),
            Text(h, { role: "small", tone: "muted" }).children(sessionWords(session))
          ),
        Row(h, { gap: 3 }).children(
          Time(h, { at: session.at, now: o.now, form: "clock", role: "small", tone: "muted" }),
          NavLink(h, { label: "Replay", href: session.replay, icon: "replay" })
        )
      )
    )

/** Checks and sessions a day at a time, newest first. A check is drawn as it is in a skill's list. */
export const HistoryList = <M>(h: Native.Tags<M>, o: HistoryListOptions<M>) => {
  switch (o.state._tag) {
    case "Loading":
      return DataList(h, { label: o.label, loading: true }, [])
    case "Empty":
      return EmptyState(h, historyEmpty(o))
    default: {
      const more = historyMore(o)
      return Stack(h, { gap: 8 }).children(
        historyDays(o.state.entries, o.now).map((day) =>
          Stack(h, { gap: 2 })
            .key(`day:${day.days}`)
            .props({ role: "region", accessibilityLabel: timeWords({ at: day.at, now: o.now, form: "day" }) })
            .children(
              Heading(h, 3).children(Time(h, { at: day.at, now: o.now, form: "day" })),
              h.view
                .props({ role: "list" })
                .style({ borderBottomWidth: 1, borderBottomColor: color.line })
                .children(
                  day.entries.map((entry) =>
                    entry._tag === "Check"
                      ? CheckItem(h, { ...o, scope: "history" }, entry.check)
                      : SessionRow(h, o, entry.session)
                  )
                )
            )
        ),
        more !== undefined && Row(h).children(Pressable(h, more))
      )
    }
  }
}
