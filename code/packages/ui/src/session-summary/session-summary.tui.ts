import type { OpenTui } from "@effect/ui-opentui"
import { Facts, Heading, NavLink, Pressable, Stack, Text } from "@tutor/design-system/tui"
import { DataList } from "../data-list/data-list.tui.ts"
import { Due } from "../due/due.view.ts"
import { ItemMenu } from "../item-menu/item-menu.tui.ts"
import { LevelMeter } from "../level/level.tui.ts"
import { Provenance } from "../provenance/provenance.view.ts"
import {
  levelsSentence,
  listed,
  type SessionSummaryOptions,
  summaryFacts,
  summaryMenu,
  summarySentence,
  summaryTitles
} from "./session-summary.logic.ts"
import { tuiKit } from "../kit/kit.tui.ts"

const Part = <M, R = never>(h: OpenTui.Tags<M>, part: keyof typeof summaryTitles, content: OpenTui.NoTextInput<M, R>) =>
  Stack(h).key(part).children(Heading(h, 3).children(summaryTitles[part]), content)

const Full = <M>(h: OpenTui.Tags<M>, { made, summary }: SessionSummaryOptions<M>) =>
  Stack(h, { gap: 4 }).children(
    Stack(h).children(
      Heading(h, 2).children("Session summary"),
      Text(h, { role: "reading" }).children(summarySentence(summary))
    ),
    summary.struggled.length > 0 && Part(h, "struggled", Text(h).children(`${listed(summary.struggled)}.`)),
    summary.levels.length > 0 &&
      Part(
        h,
        "levels",
        Stack(h, { gap: 3 }).children(
          summary.levels.map(({ from, skill, to }) =>
            Stack(h)
              .key(skill)
              .children(
                Text(h).children(skill),
                Facts(h, { layout: "rows" }, [
                  { label: "Before", value: LevelMeter(h, { skill, level: from }) },
                  { label: "Now", value: LevelMeter(h, { skill, level: to }) }
                ])
              )
          )
        )
      ),
    summary.next !== undefined && Part(h, "next", Text(h).children(summary.next)),
    summary.reviews.length > 0 &&
      Part(
        h,
        "reviews",
        DataList(
          h,
          { label: summaryTitles.reviews, compact: true },
          summary.reviews.map(({ at, skill }) => ({
            key: skill,
            title: skill,
            ends: [Due(tuiKit(h), { at, now: made.now })]
          }))
        )
      ),
    Facts(h, { layout: "columns" }, summaryFacts(summary)),
    Provenance(tuiKit(h), made)
  )

const Short = <M>(h: OpenTui.Tags<M>, o: Extract<SessionSummaryOptions<M>, { readonly size: "short" }>) => {
  const levels = levelsSentence(o.summary)
  return Stack(h).children(
    Text(h, { role: "label" }).children(summarySentence(o.summary)),
    levels !== undefined && Text(h, { tone: "quiet" }).children(levels),
    o.summary.next !== undefined && Text(h, { tone: "quiet" }).children(o.summary.next),
    o.href !== undefined && NavLink(h, { label: "See summary", href: o.href })
  )
}

export const SessionSummary = <M>(h: OpenTui.Tags<M>, o: SessionSummaryOptions<M>) => {
  const menu = summaryMenu(o)
  const words = o.size === "full" ? Full(h, o) : Short(h, o)
  return Stack(h, { gap: 4 })
    .key(o.key)
    .children(
      menu === undefined ? words : ItemMenu(h, menu, words),
      o.size === "full" && Pressable(h, { label: "Done", emphasis: "primary", onPress: o.onDone })
    )
}
