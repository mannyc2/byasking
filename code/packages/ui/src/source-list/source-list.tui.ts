import type { OpenTui } from "@effect/ui-opentui"
import { Facts, Icon, Meter, Pressable, Row, Stack, Text } from "@tutor/design-system/tui"
import { DataList } from "../data-list/data-list.tui.ts"
import { listRow } from "../evidence-list/evidence-list.tui.ts"
import { ItemMenu } from "../item-menu/item-menu.tui.ts"
import { EmptyState } from "../page/page.tui.ts"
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
const status = <M>(h: OpenTui.Tags<M>, source: SourceRow<M>) =>
  SourceState.match(source.state, {
    Ingesting: (at) => Meter(h, sourceMeter(source.title, at)),
    Ready: () => null,
    Failed: () => {
      const retry = sourceRetry(source)
      return retry === undefined ? null : Pressable(h, retry)
    },
    NotShared: () => Row(h, { gap: 2 }).children(Icon(h, { name: "lock" }), Text(h).children("Not shared"))
  })

const Source = <M>(h: OpenTui.Tags<M>, list: string, source: SourceRow<M>) => {
  const detail = sourceDetail(source.state)
  const menu = sourceMenu(list, source)
  const words = Stack(h).children(
    Text(h, { role: "label" }).children(source.title),
    detail !== undefined && Text(h, { tone: "muted" }).children(detail)
  )
  return listRow(h)
    .key(source.key)
    .children(
      menu === undefined ? words : ItemMenu(h, menu, words),
      Facts(h, { layout: "columns" }, sourceFacts(source)),
      status(h, source)
    )
}

export const SourceList = <M>(h: OpenTui.Tags<M>, o: SourceListOptions<M>) =>
  o.loading === true
    ? DataList(h, { label: "Sources", loading: true }, [])
    : o.sources.length === 0
      ? EmptyState(h, noSources)
      : Stack(h)
          .attr("aria-label", "Sources")
          .children(o.sources.map((source) => Source(h, o.key, source)))
