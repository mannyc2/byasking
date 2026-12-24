import type { OpenTui } from "@effect/ui-opentui"
import { color, grow, LinkBox, NavLink, Pressable, Skeleton, Stack, Text } from "@tutor/design-system/tui"
import { type DataListOptions, type DataListRow, goLink, loadingRows, moreButton } from "./data-list.logic.ts"

/** A hairline over each row, so rows of any height stay apart. `compact` rows are one line each and need none. */
const ruled = <M>(h: OpenTui.Tags<M>, compact: boolean) =>
  h.box.style({ flexShrink: 0, ...(compact ? {} : { border: ["top"], borderColor: color.line }) })

/** Rows of one kind of thing. A row that goes somewhere is a link as a whole. */
export const DataList = <M, R = never>(
  h: OpenTui.Tags<M>,
  o: DataListOptions<M>,
  rows: ReadonlyArray<DataListRow<OpenTui.NoTextInput<M, R>>>
) => {
  const compact = o.compact === true
  const list = Stack(h).attr("aria-label", o.label)
  if (o.loading === true) {
    return list.children(
      loadingRows.map((key) =>
        ruled(h, compact)
          .key(key)
          .children(Skeleton(h, { lines: compact ? 1 : 2 }))
      )
    )
  }
  return Stack(h, { gap: 4 }).children(
    list.children(
      rows.map(({ act, detail, ends, go, href, key, title }) => {
        const words = [
          Text(h, { role: "label" }).key("title").children(title),
          detail !== undefined && Text(h, { tone: "muted" }).key("detail").children(detail)
        ]
        return ruled(h, compact)
          .key(key)
          .children(
            h.box.style({ flexDirection: "row", alignItems: "flex-start", columnGap: 2 }).children(
              href === undefined
                ? grow(h.box).style({ flexDirection: "column", paddingX: 1 }).children(words)
                : LinkBox(h, { key: `${o.label}:${key}`, label: title, href }, words),
              ends !== undefined &&
                h.box
                  .key("ends")
                  .style({ flexDirection: "column", alignItems: "flex-end", flexShrink: 0 })
                  .children(ends.map((cell, i) => h.box.key(`end-${i}`).children(cell))),
              go !== undefined &&
                h.box
                  .key("go")
                  .style({ flexShrink: 0 })
                  .children(NavLink(h, { ...goLink(go), key: `${o.label}:${key}:go`, focused: go.focused === true })),
              act !== undefined && h.box.key("act").style({ flexShrink: 0 }).children(act)
            )
          )
      })
    ),
    o.more !== undefined && Pressable(h, moreButton(o.more))
  )
}
