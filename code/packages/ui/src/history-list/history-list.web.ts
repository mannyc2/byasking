import { timeWords } from "@tutor/design-system/options"
import { Heading, NavLink, Pressable, Row, Span, Stack, stack, Time } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import { DataList } from "../data-list/data-list.web.ts"
import { CheckItem } from "../evidence-list/evidence-list.web.ts"
import { EmptyState } from "../page/page.web.ts"
import {
  historyDays,
  historyEmpty,
  type HistoryListOptions,
  historyMore,
  type HistorySession,
  sessionWords
} from "./history-list.logic.ts"

/** A session in one line, with its time and a way to watch it again. */
const SessionRow = <M>(h: Html.H<M>, o: HistoryListOptions<M>, session: HistorySession) =>
  h.li
    .class("c-history-session")
    .key(`session:${session.key}`)
    .children(
      Stack(h, { gap: 0 }).children(
        Span(h, { role: "label" }).children(session.course),
        Span(h, { role: "small", tone: "muted" }).children(sessionWords(session))
      ),
      Row(h, { gap: 3 }).children(
        Time(h, { at: session.at, now: o.now, form: "clock", role: "small", tone: "muted" }),
        NavLink(h, { label: "Replay", href: session.replay, icon: "replay" })
      )
    )

/** Checks and sessions a day at a time, newest first. A check is drawn as it is in a skill's list. */
export const HistoryList = <M>(h: Html.H<M>, o: HistoryListOptions<M>) => {
  switch (o.state._tag) {
    case "Loading":
      return DataList(h, { label: o.label, loading: true }, [])
    case "Empty":
      return EmptyState(h, historyEmpty(o))
    default: {
      const more = historyMore(o)
      return Stack(h, { gap: 8, align: "stretch" })
        .class("c-history")
        .children(
          historyDays(o.state.entries, o.now).map((day) =>
            stack(h.section.class("c-history-day"), { gap: 2 })
              .key(`day:${day.days}`)
              .attr("aria-label", timeWords({ at: day.at, now: o.now, form: "day" }))
              .children(
                Heading(h, 3).children(Time(h, { at: day.at, now: o.now, form: "day" })),
                h.ul
                  .class("c-history-entries")
                  .children(
                    day.entries.map((entry) =>
                      entry._tag === "Check"
                        ? CheckItem(h, { ...o, scope: "history" }, entry.check)
                        : SessionRow(h, o, entry.session)
                    )
                  )
              )
          ),
          more !== undefined && Pressable(h, more).class("c-history-more")
        )
    }
  }
}
