import { NavLink, Pressable, ScreenReaderOnly, Skeleton, Span, Stack, stack } from "@tutor/design-system/web"
import type { View } from "effect/ui"
import type { Html } from "effect/ui/html"
import { type DataListOptions, type DataListRow, loadingRows, moreButton } from "./data-list.logic.ts"

export const DataList = <M>(
  h: Html.H<M>,
  o: DataListOptions<M>,
  rows: ReadonlyArray<DataListRow<View.Content<M, never>>>
) => {
  const list = h.ul
    .class("c-list")
    .attrs({ "aria-label": o.label, "data-compact": o.compact === true ? "" : undefined })
  if (o.loading === true) {
    return h.div
      .attr("role", "status")
      .children(
        ScreenReaderOnly(h).children("Loading"),
        list
          .attr("aria-hidden", "true")
          .children(
            loadingRows.map((key) =>
              h.li.key(key).children(Skeleton(h, { role: "small", lines: o.compact === true ? 1 : 2 }))
            )
          )
      )
  }
  const columns = Math.max(0, ...rows.map(({ ends }) => ends?.length ?? 0))
  return Stack(h, { gap: 4, align: "start" }).children(
    list
      .attr("data-ends", columns === 0 ? undefined : "")
      .style({ "--ends": String(columns) })
      .children(
        rows.map(({ detail, ends, href, key, title }) =>
          h.li.key(key).children(
            stack(h.div.class("c-list-words"), { gap: 0 }).children(
              href === undefined
                ? Span(h, { role: "label" }).children(title)
                : NavLink(h, { label: title, href }).class("c-list-link"),
              detail !== undefined && Span(h, { role: "small", tone: "muted" }).children(detail)
            ),
            // A row with fewer ends puts them in the last columns, so each lines up with the same kind above it.
            ends?.map((end, i) =>
              h.div
                .class("c-list-end")
                .key(`end-${i}`)
                .style({ "--at": String(columns - ends.length + 2 + i) })
                .children(end)
            )
          )
        )
      ),
    o.more !== undefined && Pressable(h, moreButton(o.more))
  )
}
