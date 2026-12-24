import type { OpenTui } from "@effect/ui-opentui"
import { color, Heading, NavLink, Pressable, Row, Stack, Text } from "@tutor/design-system/tui"
import {
  type EmptyStateOptions,
  type ErrorStateOptions,
  errorWords,
  type PageHeaderOptions,
  retryButton,
  type SectionOptions
} from "./page.logic.ts"

/** `actions` holds one primary button at most. */
export const PageHeader = <M, R = never>(
  h: OpenTui.Tags<M>,
  o: PageHeaderOptions,
  actions?: OpenTui.NoTextInput<M, R>
) =>
  Stack(h).children(
    Heading(h, 1).children(o.title),
    o.description !== undefined && Text(h, { tone: "quiet" }).children(o.description),
    actions !== undefined && h.box.style({ paddingTop: 1 }).children(actions)
  )

export const Section = <M, R = never>(h: OpenTui.Tags<M>, o: SectionOptions, content: OpenTui.NoTextInput<M, R>) =>
  Stack(h)
    .attr("aria-label", o.title)
    .children(
      Row(h, { gap: 3, justify: "between" }).children(
        Heading(h, 2).children(o.title),
        o.link !== undefined && NavLink(h, { key: `section:${o.title}`, ...o.link })
      ),
      content
    )

/** A screen's main part: its header, then what's on it. */
export const Page = <M, R = never>(
  h: OpenTui.Tags<M>,
  o: PageHeaderOptions,
  content: OpenTui.NoTextInput<M, R>,
  actions?: OpenTui.NoTextInput<M, R>
) => Stack(h, { gap: 4 }).children(PageHeader(h, o, actions), content)

export const EmptyState = <M>(h: OpenTui.Tags<M>, o: EmptyStateOptions<M>) =>
  Stack(h).children(
    Heading(h, o.level ?? 3).children(o.title),
    Text(h, { tone: "quiet" }).children(o.body),
    (o.link !== undefined || o.action !== undefined) &&
      Row(h, { gap: 3 })
        .style({ paddingTop: 1 })
        .children(
          o.link !== undefined && NavLink(h, { key: `empty:${o.link.href}`, ...o.link, emphasis: "primary" }),
          o.action !== undefined && Pressable(h, o.action)
        )
  )

export const ErrorState = <M>(h: OpenTui.Tags<M>, o: ErrorStateOptions<M>) => {
  const { body, title } = errorWords(o)
  const retry = retryButton(o)
  return Stack(h).children(
    Heading(h, 3).children(title),
    Text(h, { tone: "quiet" }).children(body),
    (retry !== undefined || o.link !== undefined) &&
      Row(h, { gap: 3 })
        .style({ paddingTop: 1 })
        .children(
          retry !== undefined && Pressable(h, retry),
          o.link !== undefined && NavLink(h, { key: `away:${o.what}`, ...o.link })
        )
  )
}

/** A row of a list, ruled above. */
export const listRow = <M>(h: OpenTui.Tags<M>) =>
  h.box.style({ flexDirection: "column", flexShrink: 0, border: ["top"], borderColor: color.line })
