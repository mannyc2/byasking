import { NavLink, Pressable, ScreenReaderOnly, Skeleton, Span, Stack, stack } from "@tutor/design-system/web"
import type { View } from "effect/ui"
import type { Html } from "effect/ui/html"
import { type DataListOptions, type DataListRow, goLink, loadingRows, moreButton } from "./data-list.logic.ts"

export const DataList = <M>(h: Html.H<M>, o: DataListOptions<M>, rows: ReadonlyArray<DataListRow<View.Input<M>>>) => {
  const list = h.ul
    .class("c-panel c-rows c-list")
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
  const leads = rows.some(({ lead }) => lead !== undefined)
  const goes = rows.some(({ go }) => go !== undefined)
  const acts = goes || rows.some(({ act }) => act !== undefined)
  // The words start in the second column once anything leads a row.
  const first = leads ? 3 : 2
  return Stack(h, { gap: 4, align: "start" })
    .class("c-list-box")
    .children(
      list
        .attrs({
          "data-ends": columns === 0 ? undefined : "",
          "data-lead": leads ? "" : undefined,
          "data-act": acts ? "" : undefined,
          "data-go": goes ? "" : undefined
        })
        .style({ "--ends": String(columns) })
        .children(
          rows.map(({ act, detail, ends, go, href, key, lead, meta, title }) =>
            h.li.key(key).children(
              leads && h.div.class("c-list-lead").children(lead),
              stack(h.div.class("c-list-words"), { gap: 0 }).children(
                href === undefined
                  ? Span(h, { role: "label" }).children(title)
                  : NavLink(h, { label: title, href }).class("c-list-link"),
                detail !== undefined && Span(h, { role: "small", tone: "muted" }).children(detail),
                meta !== undefined && h.div.class("c-list-meta").children(meta)
              ),
              // A row with fewer ends puts them in the last columns, so each lines up with the same kind above it.
              ends?.map((end, i) =>
                h.div
                  .class("c-list-end")
                  .key(`end-${i}`)
                  .style({ "--at": String(columns - ends.length + first + i) })
                  .children(end)
              ),
              go !== undefined &&
                h.div
                  .class("c-list-act")
                  .children(NavLink(h, goLink(go)).class("c-list-go").attr("aria-label", go.name)),
              act !== undefined && h.div.class("c-list-act").children(act)
            )
          )
        ),
      o.more !== undefined && Pressable(h, { ...moreButton(o.more), emphasis: "soft" })
    )
}
