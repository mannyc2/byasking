import type { Native } from "@effect/ui-native"
import { Announce, Heading, NavLink, Pressable, Row, Stack, Text } from "@tutor/design-system/native"
import { space } from "@tutor/design-system/tokens"
import { Emblem } from "../emblem/emblem.native.ts"
import { panelLook } from "../panel/panel.native.ts"
import {
  type EmptyStateOptions,
  type ErrorStateOptions,
  errorWords,
  type PageHeaderOptions,
  retryButton,
  type SectionOptions
} from "./page.logic.ts"
import { Tile } from "../tile/tile.native.ts"

/** `actions` holds one primary button at most. */
export const PageHeader = <M, R = never>(h: Native.Tags<M>, o: PageHeaderOptions, actions?: Native.NoTextInput<M, R>) =>
  Stack(h, { gap: 3 }).children(
    o.emblem !== undefined && Emblem(h, { title: o.emblem, size: "large" }),
    Stack(h, { gap: 1 }).children(
      Heading(h, 1).children(o.title),
      o.description !== undefined && Text(h, { tone: "quiet" }).children(o.description)
    ),
    actions !== undefined && h.view.style({ marginTop: space[1] }).children(actions)
  )

/** A region VoiceOver can move between, named by its title as on the web. */
export const Section = <M, R = never>(h: Native.Tags<M>, o: SectionOptions, content: Native.NoTextInput<M, R>) =>
  Stack(h, { gap: 3 })
    .props({ role: "region", accessibilityLabel: o.title })
    .children(
      Row(h, { gap: 3, justify: "between" }).children(
        Stack(h, { gap: 0 })
          .style({ flexShrink: 1 })
          .children(
            Heading(h, 2).children(o.title),
            o.detail !== undefined && Text(h, { role: "small", tone: "muted" }).children(o.detail)
          ),
        o.link !== undefined &&
          NavLink(h, { ...o.link, emphasis: "bare", size: "small", icon: "forward", iconAfter: true })
      ),
      content
    )

/** What stands in for a list: a panel of its own, with a picture of what's missing in a soft disc. */
const standIn = <M>(h: Native.Tags<M>) =>
  Stack(h, { gap: 3, align: "start" }).style({ ...panelLook(), padding: space[5] })

export const EmptyState = <M>(h: Native.Tags<M>, o: EmptyStateOptions<M>) =>
  standIn(h).children(
    o.icon !== undefined && Tile(h, { icon: o.icon }),
    Stack(h, { gap: 1 }).children(
      Heading(h, o.level ?? 3, { role: "subheading" }).children(o.title),
      Text(h, { tone: "quiet" }).children(o.body)
    ),
    o.link !== undefined && NavLink(h, { ...o.link, emphasis: "primary" }),
    o.action !== undefined && Pressable(h, o.action)
  )

export const ErrorState = <M>(h: Native.Tags<M>, o: ErrorStateOptions<M>) => {
  const { body, title } = errorWords(o)
  const retry = retryButton(o)
  return standIn(h).children(
    Tile(h, { icon: "notice", tone: "quiet" }),
    Stack(h, { gap: 1 }).children(
      Heading(h, 3).children(title),
      Text(h, { tone: "quiet" }).children(body),
      Announce(h, { text: `${title}. ${body}` })
    ),
    retry !== undefined && Pressable(h, retry),
    o.link !== undefined && NavLink(h, o.link)
  )
}
