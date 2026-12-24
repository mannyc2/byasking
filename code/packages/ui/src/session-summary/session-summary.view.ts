import { Due } from "../due/due.view.ts"
import type { Content, ScreenKit, ScreenLinkKit } from "../kit/kit.ts"
import { Provenance } from "../provenance/provenance.view.ts"
import {
  levelsSentence,
  listed,
  moveWords,
  type SessionSummaryOptions,
  summaryMenu,
  summarySentence,
  summaryStats,
  summaryTitles
} from "./session-summary.logic.ts"

const Part = <M>(Ui: ScreenKit<M>, part: keyof typeof summaryTitles, content: Content<M>) =>
  Ui.Region({ label: summaryTitles[part], gap: 2 })
    .key(part)
    .children(Ui.Heading(3, { role: "label" }).children(summaryTitles[part]), content)

/** The numbers first, then what moved, then what's next. */
const Full = <M>(Ui: ScreenLinkKit<M>, { made, summary }: SessionSummaryOptions<M>) =>
  Ui.look(Ui.Stack({ gap: 6 }), { web: "c-sum" }).children(
    Ui.Stack({ gap: 1 }).children(
      Ui.Heading(2, { role: "title" }).children("Session summary"),
      Ui.Text({ tone: "quiet" }).children(summarySentence(summary))
    ),
    Ui.Stats(summaryStats(summary)),
    summary.levels.length > 0 &&
      Part(
        Ui,
        "levels",
        Ui.DataList(
          { label: summaryTitles.levels, compact: true },
          summary.levels.map((move) => ({
            key: move.skill,
            title: move.skill,
            detail: moveWords(move),
            lead: Ui.LevelRing({ skill: move.skill, level: move.to })
          }))
        )
      ),
    summary.struggled.length > 0 && Part(Ui, "struggled", Ui.Text().children(`${listed(summary.struggled)}.`)),
    summary.next !== undefined && Part(Ui, "next", Ui.Text().children(summary.next)),
    summary.reviews.length > 0 &&
      Part(
        Ui,
        "reviews",
        Ui.DataList(
          { label: summaryTitles.reviews, compact: true },
          summary.reviews.map(({ at, skill }) => ({ key: skill, title: skill, ends: [Due(Ui, { at, now: made.now })] }))
        )
      ),
    Provenance(Ui, made)
  )

const Short = <M>(Ui: ScreenLinkKit<M>, o: Extract<SessionSummaryOptions<M>, { readonly size: "short" }>) => {
  const levels = levelsSentence(o.summary)
  const quiet = { role: "small", tone: "quiet" } as const
  return Ui.look(Ui.Stack({ gap: 1 }), { web: "c-sum" }).children(
    Ui.Text({ role: "label" }).children(summarySentence(o.summary)),
    levels !== undefined && Ui.Text(quiet).children(levels),
    o.summary.next !== undefined && Ui.Text(quiet).children(o.summary.next),
    o.href !== undefined &&
      Ui.Fit(
        Ui.NavLink({
          key: `${o.key}:summary`,
          label: "See summary",
          href: o.href,
          ...(Ui.surface === "web" && { icon: "arrow", iconAfter: true })
        })
      )
  )
}

export const SessionSummary = <M>(Ui: ScreenLinkKit<M>, o: SessionSummaryOptions<M>) => {
  const menu = summaryMenu(o)
  const full = o.size === "full"
  const words = full ? Full(Ui, o) : Short(Ui, o)
  return Ui.Stack({ gap: 6, align: "stretch" })
    .key(o.key)
    .children(
      menu === undefined ? words : Ui.ItemMenu(menu, words, { align: full ? "start" : "center" }),
      full && Ui.Fit(Ui.Pressable({ label: "Done", emphasis: "primary", size: "large", onPress: o.onDone }))
    )
}
