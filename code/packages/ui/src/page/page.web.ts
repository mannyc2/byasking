import { Heading, NavLink, Pressable, Row, row, Stack, stack, Text } from "@tutor/design-system/web"
import type { View } from "effect/ui"
import type { Html } from "effect/ui/html"
import {
  type EmptyStateOptions,
  type ErrorStateOptions,
  errorWords,
  type PageHeaderOptions,
  retryButton,
  type SectionOptions
} from "./page.logic.ts"

/** `actions` holds one primary button at most. */
export const PageHeader = <M>(h: Html.H<M>, o: PageHeaderOptions, actions?: View.Content<M, never>) =>
  stack(h.header, { gap: 3, align: "start" }).children(
    o.back !== undefined && NavLink(h, { ...o.back, icon: "back" }),
    Row(h, { gap: 4, justify: "between", wrap: true })
      .class("c-page-title")
      .children(
        Stack(h, { gap: 2 }).children(
          Heading(h, 1).children(o.title),
          o.description !== undefined && Text(h, { tone: "quiet" }).class("c-page-words").children(o.description)
        ),
        actions !== undefined && Row(h, { gap: 2 }).children(actions)
      )
  )

export const Section = <M>(h: Html.H<M>, o: SectionOptions, content: View.Content<M, never>) =>
  stack(h.section, { gap: 4 })
    .attr("aria-label", o.title)
    .children(
      row(h.header, { gap: 3, justify: "between", align: "baseline" }).children(
        Heading(h, 2).children(o.title),
        o.link !== undefined && NavLink(h, o.link)
      ),
      content
    )

export const EmptyState = <M>(h: Html.H<M>, o: EmptyStateOptions<M>) =>
  Stack(h, { gap: 2, align: "start" }).children(
    Heading(h, o.level ?? 3, o.level === 2 ? { role: "subheading" } : {}).children(o.title),
    Text(h, { tone: "quiet" }).class("c-page-words").children(o.body),
    o.action !== undefined && Pressable(h, o.action).class("c-page-action")
  )

export const ErrorState = <M>(h: Html.H<M>, o: ErrorStateOptions<M>) => {
  const { body, title } = errorWords(o)
  const retry = retryButton(o)
  return Stack(h, { gap: 2, align: "start" }).children(
    Stack(h, { gap: 2 })
      .attr("role", "alert")
      .children(Heading(h, 3).children(title), Text(h, { tone: "quiet" }).class("c-page-words").children(body)),
    (retry !== undefined || o.link !== undefined) &&
      Row(h, { gap: 4, wrap: true })
        .class("c-page-action")
        .children(retry !== undefined && Pressable(h, retry), o.link !== undefined && NavLink(h, o.link))
  )
}
