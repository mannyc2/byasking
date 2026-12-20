import type { Native } from "@effect/ui-native"
import { Announce, Heading, NavLink, Pressable, Row, Stack, Text } from "@tutor/design-system/native"
import { space } from "@tutor/design-system/tokens"
import {
  type EmptyStateOptions,
  type ErrorStateOptions,
  errorWords,
  type PageHeaderOptions,
  retryButton,
  type SectionOptions
} from "./page.logic.ts"

/** `actions` holds one primary button at most. */
export const PageHeader = <M, R = never>(h: Native.Tags<M>, o: PageHeaderOptions, actions?: Native.NoTextInput<M, R>) =>
  Stack(h, { gap: 2 }).children(
    Heading(h, 1).children(o.title),
    o.description !== undefined && Text(h, { tone: "quiet" }).children(o.description),
    actions !== undefined && h.view.style({ marginTop: space[2] }).children(actions)
  )

/** A region VoiceOver can move between, named by its title as on the web. */
export const Section = <M, R = never>(h: Native.Tags<M>, o: SectionOptions, content: Native.NoTextInput<M, R>) =>
  Stack(h, { gap: 3 })
    .props({ role: "region", accessibilityLabel: o.title })
    .children(
      Row(h, { gap: 3, justify: "between" }).children(
        Heading(h, 2).style({ flexShrink: 1 }).children(o.title),
        o.link !== undefined && NavLink(h, o.link)
      ),
      content
    )

export const EmptyState = <M>(h: Native.Tags<M>, o: EmptyStateOptions<M>) =>
  Stack(h, { gap: 2 }).children(
    Heading(h, o.level ?? 3, o.level === 2 ? { role: "subheading" } : {}).children(o.title),
    Text(h, { tone: "quiet" }).children(o.body),
    o.action !== undefined && h.view.style({ marginTop: space[3] }).children(Pressable(h, o.action))
  )

export const ErrorState = <M>(h: Native.Tags<M>, o: ErrorStateOptions<M>) => {
  const { body, title } = errorWords(o)
  const retry = retryButton(o)
  return Stack(h, { gap: 2 }).children(
    Heading(h, 3).children(title),
    Text(h, { tone: "quiet" }).children(body),
    Announce(h, { text: `${title}. ${body}` }),
    retry !== undefined && h.view.style({ marginTop: space[3] }).children(Pressable(h, retry)),
    o.link !== undefined && NavLink(h, o.link)
  )
}
