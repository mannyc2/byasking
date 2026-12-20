import type { Native } from "@effect/ui-native"
import { Facts, Icon, Meter, Pressable, Row, Stack, Text } from "@tutor/design-system/native"
import { color } from "@tutor/design-system/native/theme"
import { space } from "@tutor/design-system/tokens"
import { DataList } from "../data-list/data-list.native.ts"
import { ItemMenu } from "../item-menu/item-menu.native.ts"
import { EmptyState } from "../page/page.native.ts"
import {
  noSources,
  sourceDetail,
  sourceFacts,
  type SourceListOptions,
  sourceMenu,
  sourceMeter,
  sourceRetry,
  type SourceRow,
  SourceState
} from "./source-list.logic.ts"

/** How far it is, or what to do about it. */
const status = <M>(h: Native.Tags<M>, source: SourceRow<M>) =>
  SourceState.match(source.state, {
    Ingesting: (at) => Meter(h, sourceMeter(source.title, at)),
    Ready: () => null,
    Failed: () => {
      const retry = sourceRetry(source)
      return retry === undefined ? null : Row(h).children(Pressable(h, retry))
    },
    NotShared: () =>
      Row(h, { gap: 2 }).children(
        Icon(h, { name: "lock", role: "small" }),
        Text(h, { role: "small" }).children("Not shared")
      )
  })

/** A phone has no room for the facts beside the title, so `DataList`'s rows don't fit and these go under it. */
const Source = <M>(h: Native.Tags<M>, list: string, source: SourceRow<M>) => {
  const detail = sourceDetail(source.state)
  const menu = sourceMenu(list, source)
  const words = Stack(h, { gap: 1 }).children(
    Text(h, { role: "label" }).children(source.title),
    detail !== undefined && Text(h, { role: "small", tone: "muted" }).children(detail)
  )
  return Stack(h, { gap: 3 })
    .key(source.key)
    .prop("role", "listitem")
    .style({ paddingVertical: space[4], borderTopWidth: 1, borderTopColor: color.line })
    .children(
      menu === undefined ? words : ItemMenu(h, menu, words),
      Facts(h, { layout: "columns" }, sourceFacts(source)),
      status(h, source)
    )
}

export const SourceList = <M>(h: Native.Tags<M>, o: SourceListOptions<M>) =>
  o.loading === true
    ? DataList(h, { label: "Sources", loading: true }, [])
    : o.sources.length === 0
      ? EmptyState(h, noSources)
      : h.view
          .props({ role: "list", accessibilityLabel: "Sources" })
          .children(o.sources.map((source) => Source(h, o.key, source)))
