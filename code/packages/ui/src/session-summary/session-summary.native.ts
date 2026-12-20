import type { Native } from "@effect/ui-native"
import { Facts, Heading, NavLink, Pressable, Stack, stack, Text } from "@tutor/design-system/native"
import { DataList } from "../data-list/data-list.native.ts"
import { Due } from "../due/due.native.ts"
import { ItemMenu } from "../item-menu/item-menu.native.ts"
import { LevelMeter } from "../level/level.native.ts"
import { Provenance } from "../provenance/provenance.native.ts"
import {
  levelsSentence,
  listed,
  type SessionSummaryOptions,
  summaryFacts,
  summaryMenu,
  summarySentence,
  summaryTitles
} from "./session-summary.logic.ts"

const Part = <M, R = never>(h: Native.Tags<M>, part: keyof typeof summaryTitles, content: Native.NoTextInput<M, R>) =>
  Stack(h, { gap: 2 })
    .key(part)
    .children(Heading(h, 3, { role: "label" }).children(summaryTitles[part]), content)

const Full = <M>(h: Native.Tags<M>, { made, summary }: SessionSummaryOptions<M>) =>
  stack(h.view, { gap: 6 }).children(
    Stack(h, { gap: 2 }).children(
      Heading(h, 2).children("Session summary"),
      Text(h, { role: "reading" }).children(summarySentence(summary))
    ),
    summary.struggled.length > 0 && Part(h, "struggled", Text(h).children(`${listed(summary.struggled)}.`)),
    summary.levels.length > 0 &&
      Part(
        h,
        "levels",
        Stack(h, { gap: 4 }).children(
          summary.levels.map(({ from, skill, to }) =>
            Stack(h, { gap: 1 })
              .key(skill)
              .children(
                Text(h).children(skill),
                Facts(h, { layout: "columns" }, [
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
          summary.reviews.map(({ at, skill }) => ({ key: skill, title: skill, ends: [Due(h, { at, now: made.now })] }))
        )
      ),
    Facts(h, { layout: "columns" }, summaryFacts(summary)),
    Provenance(h, made)
  )

const Short = <M>(h: Native.Tags<M>, o: Extract<SessionSummaryOptions<M>, { readonly size: "short" }>) => {
  const levels = levelsSentence(o.summary)
  return stack(h.view, { gap: 1 }).children(
    Text(h, { role: "label" }).children(summarySentence(o.summary)),
    levels !== undefined && Text(h, { role: "small", tone: "quiet" }).children(levels),
    o.summary.next !== undefined && Text(h, { role: "small", tone: "quiet" }).children(o.summary.next),
    o.href !== undefined && NavLink(h, { label: "See summary", href: o.href })
  )
}

export const SessionSummary = <M>(h: Native.Tags<M>, o: SessionSummaryOptions<M>) => {
  const menu = summaryMenu(o)
  const words = o.size === "full" ? Full(h, o) : Short(h, o)
  return Stack(h, { gap: 6 })
    .key(o.key)
    .children(
      menu === undefined ? words : ItemMenu(h, menu, words),
      o.size === "full" && Pressable(h, { label: "Done", emphasis: "primary", onPress: o.onDone })
    )
}
