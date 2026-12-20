import { Facts, Icon, Meter, Pressable, Row, Span } from "@tutor/design-system/web"
import type { View } from "effect/ui"
import type { Html } from "effect/ui/html"
import { DataList } from "../data-list/data-list.web.ts"
import { ItemMenu } from "../item-menu/item-menu.web.ts"
import { EmptyState } from "../page/page.web.ts"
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

/** What ends a source's row: how far it is, or what to do about it. */
const status = <M>(h: Html.H<M>, source: SourceRow<M>) =>
  SourceState.match(source.state, {
    Ingesting: (at) => Meter(h, sourceMeter(source.title, at)),
    Ready: () => null,
    Failed: () => {
      const retry = sourceRetry(source)
      return retry === undefined ? null : Pressable(h, retry)
    },
    NotShared: () =>
      Row(h, { gap: 2 }).children(
        Icon(h, { name: "lock", role: "small" }),
        Span(h, { role: "small" }).children("Not shared")
      )
  })

const end = <M>(h: Html.H<M>, list: string, source: SourceRow<M>): View.Content<M, never> => {
  const menu = sourceMenu(list, source)
  const shown = h.div.class("c-source-end").children(status(h, source))
  return menu === undefined ? shown : ItemMenu(h, menu, shown.attr("data-menu", ""))
}

export const SourceList = <M>(h: Html.H<M>, o: SourceListOptions<M>) =>
  o.loading !== true && o.sources.length === 0
    ? EmptyState(h, noSources)
    : h.div.class("c-source-list").children(
        DataList(
          h,
          { label: "Sources", loading: o.loading === true },
          o.sources.map((source) => {
            const detail = sourceDetail(source.state)
            return {
              key: source.key,
              title: source.title,
              ...(detail === undefined ? {} : { detail }),
              ends: [Facts(h, { layout: "columns" }, sourceFacts(source)), end(h, o.key, source)]
            }
          })
        )
      )
