import { Facts, Heading, NavLink, Pressable, Row, Span, stack, Stack, Text } from "@tutor/design-system/web"
import type { View } from "effect/ui"
import type { Html } from "effect/ui/html"
import { DataList } from "../data-list/data-list.web.ts"
import { Due } from "../due/due.web.ts"
import { ItemMenu } from "../item-menu/item-menu.web.ts"
import { LevelMeter } from "../level/level.web.ts"
import { Provenance } from "../provenance/provenance.web.ts"
import {
  levelsSentence,
  listed,
  type SessionSummaryOptions,
  summaryFacts,
  summaryMenu,
  summarySentence,
  summaryTitles
} from "./session-summary.logic.ts"

const Part = <M>(h: Html.H<M>, part: keyof typeof summaryTitles, content: View.Content<M, never>) =>
  stack(h.section, { gap: 2 })
    .key(part)
    .attr("aria-label", summaryTitles[part])
    .children(Heading(h, 3, { role: "label" }).children(summaryTitles[part]), content)

const Full = <M>(h: Html.H<M>, { made, summary }: SessionSummaryOptions<M>) =>
  stack(h.div.class("c-sum"), { gap: 6 }).children(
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
                Span(h).children(skill),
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

const Short = <M>(h: Html.H<M>, o: Extract<SessionSummaryOptions<M>, { readonly size: "short" }>) => {
  const levels = levelsSentence(o.summary)
  return stack(h.div.class("c-sum"), { gap: 1 }).children(
    Text(h, { role: "label" }).children(summarySentence(o.summary)),
    levels !== undefined && Text(h, { role: "small", tone: "quiet" }).children(levels),
    o.summary.next !== undefined && Text(h, { role: "small", tone: "quiet" }).children(o.summary.next),
    o.href !== undefined && Row(h).children(NavLink(h, { label: "See summary", href: o.href }))
  )
}

export const SessionSummary = <M>(h: Html.H<M>, o: SessionSummaryOptions<M>) => {
  const menu = summaryMenu(o)
  const words = o.size === "full" ? Full(h, o) : Short(h, o)
  return Stack(h, { gap: 6, align: "stretch" })
    .key(o.key)
    .children(
      menu === undefined ? words : ItemMenu(h, menu, words),
      o.size === "full" && Row(h).children(Pressable(h, { label: "Done", emphasis: "primary", onPress: o.onDone }))
    )
}
