import { Heading, NavLink, Pressable, Row, Stack, stack, Text } from "@tutor/design-system/web"
import type { View } from "effect/ui"
import type { Html } from "effect/ui/html"
import { Emblem } from "../emblem/emblem.web.ts"
import {
  type EmptyStateOptions,
  type ErrorStateOptions,
  errorWords,
  type PageHeaderOptions,
  retryButton,
  type SectionOptions
} from "./page.logic.ts"
import { Tile } from "../tile/tile.web.ts"

/** `actions` holds one primary button at most. */
export const PageHeader = <M>(h: Html.H<M>, o: PageHeaderOptions, actions?: View.Input<M>) =>
  stack(h.header, { gap: 3, align: "start" }).children(
    o.back !== undefined &&
      NavLink(h, { ...o.back, icon: "back", emphasis: "bare", size: "small" }).class("c-page-back"),
    h.div.class("c-page-title").children(
      o.emblem !== undefined && Emblem(h, { title: o.emblem, size: "large" }),
      Stack(h, { gap: 1 })
        .class("c-page-heading")
        .children(
          Heading(h, 1).children(o.title),
          o.description !== undefined && Text(h, { tone: "quiet" }).class("c-page-words").children(o.description)
        ),
      actions !== undefined && Row(h, { gap: 2 }).class("c-page-actions").children(actions)
    )
  )

export const Section = <M>(h: Html.H<M>, o: SectionOptions, content: View.Input<M> | undefined) =>
  stack(h.section, { gap: 4 })
    .attr("aria-label", o.title)
    .children(
      h.header
        .class("c-page-section")
        .children(
          Stack(h, { gap: 0 }).children(
            Heading(h, 2).children(o.title),
            o.detail !== undefined && Text(h, { role: "small", tone: "muted" }).children(o.detail)
          ),
          o.link !== undefined &&
            NavLink(h, { ...o.link, emphasis: "bare", size: "small", icon: "forward", iconAfter: true })
        ),
      content
    )

export const EmptyState = <M>(h: Html.H<M>, o: EmptyStateOptions<M>) =>
  h.div.class("c-panel c-empty").children(
    o.icon !== undefined && Tile(h, { icon: o.icon }),
    Heading(h, o.level ?? 3, { role: "subheading" }).children(o.title),
    Text(h, { tone: "quiet" }).class("c-page-words").children(o.body),
    (o.link !== undefined || o.action !== undefined) &&
      Row(h, { gap: 2, wrap: true })
        .class("c-page-action")
        .children(
          o.link !== undefined && NavLink(h, { ...o.link, emphasis: "primary" }),
          o.action !== undefined && Pressable(h, o.action)
        )
  )

export const ErrorState = <M>(h: Html.H<M>, o: ErrorStateOptions<M>) => {
  const { body, title } = errorWords(o)
  const retry = retryButton(o)
  return h.div.class("c-panel c-empty").children(
    Tile(h, { icon: "notice", tone: "quiet" }),
    Stack(h, { gap: 1 })
      .attr("role", "alert")
      .children(Heading(h, 3).children(title), Text(h, { tone: "quiet" }).class("c-page-words").children(body)),
    (retry !== undefined || o.link !== undefined) &&
      Row(h, { gap: 2, wrap: true })
        .class("c-page-action")
        .children(
          retry !== undefined && Pressable(h, retry),
          o.link !== undefined && NavLink(h, { ...o.link, emphasis: "bare" })
        )
  )
}
