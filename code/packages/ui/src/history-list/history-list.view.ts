import { timeWords } from "@tutor/design-system/options"
import { GradeBadge } from "../evidence-list/evidence-list.view.ts"
import type { Content, LinkKit } from "../kit/kit.ts"
import {
  historyDays,
  historyEmpty,
  type HistoryListOptions,
  historyMore,
  type HistorySession,
  sessionWords,
  skillGrades
} from "./history-list.logic.ts"

/** One session: the course, who taught it and when, over the skills it checked. A skill opens its own screen. */
const Session = <M>(Ui: LinkKit<M>, o: HistoryListOptions<M>, session: HistorySession) =>
  Ui.Stack({ gap: Ui.surface === "tui" ? 0 : 3 })
    .key(session.key)
    .children(
      (Ui.surface === "tui" ? Ui.Row({ gap: 4, align: "start", justify: "between" }) : Ui.Row({ gap: 3 })).children(
        Ui.Emblem({ title: session.course }),
        Ui.look(Ui.Stack({ gap: 0 }), { native: { flexGrow: 1, flexShrink: 1 }, tui: { flexShrink: 1 } }).children(
          Ui.Text({ role: "label" }).children(session.course),
          Ui.Text({ role: "small", tone: "muted" }).children(sessionWords(session))
        ),
        Ui.Time({
          at: session.at,
          now: o.now,
          form: "clock",
          role: "small",
          tone: "muted",
          nowrap: Ui.surface === "tui"
        })
      ),
      session.skills.length > 0 &&
        Ui.DataList(
          {
            // In a terminal the label names each link's key, so it's the session's own.
            label: `Skills checked in ${session.course}${Ui.surface === "tui" ? `, ${session.key}` : ""}`,
            compact: true
          },
          session.skills.map((skill) => ({
            key: skill.key,
            title: skill.name,
            href: skill.href,
            ends: skillGrades(skill).map((grade) => GradeBadge(Ui, grade))
          }))
        )
    )

/** Sessions a day at a time, newest first. The web draws a day's `sessions` in panels of its own. */
export const HistoryList = <M>(
  Ui: LinkKit<M>,
  o: HistoryListOptions<M>,
  sessions: (day: ReadonlyArray<HistorySession>) => Content<M> = (day) => day.map((session) => Session(Ui, o, session))
) => {
  if (o.state._tag === "Loading") return Ui.DataList({ label: o.label, loading: true }, [])
  if (o.state._tag === "Empty") return Ui.EmptyState(historyEmpty(o))
  const more = historyMore(o)
  return Ui.look(Ui.Stack({ gap: Ui.surface === "tui" ? 4 : 8, align: "stretch" }), { web: "c-history" }).children(
    historyDays(o.state.sessions, o.now).map((day) => {
      const label = timeWords({ at: day.at, now: o.now, form: "day" })
      const root = Ui.look(Ui.Region({ label, gap: Ui.surface === "native" ? 5 : 4 }), { web: "c-history-day" })
      return (Ui.surface === "native" ? Ui.named(root, "region", label) : root)
        .key(`day:${day.days}`)
        .children(Ui.Heading(2).children(label), sessions(day.sessions))
    }),
    more !== undefined &&
      (Ui.surface === "web"
        ? Ui.look(Ui.Pressable(more), { web: "c-history-more" })
        : Ui.Row().children(Ui.Pressable(more)))
  )
}
