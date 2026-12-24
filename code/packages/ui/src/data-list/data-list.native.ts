import type { Native } from "@effect/ui-native"
import { Link as KitLink } from "@effect/ui-native/kit/Link"
import { Announce, NavLink, Pressable, Skeleton, Stack, stack, Text } from "@tutor/design-system/native"
import { pressedStyle } from "@tutor/design-system/native/theme"
import { layout, space } from "@tutor/design-system/tokens"
import { rowLook, rowsLook } from "../panel/panel.native.ts"
import { type DataListOptions, type DataListRow, goLink, loadingRows, moreButton } from "./data-list.logic.ts"

const rowStyle = (compact: boolean, first: boolean): Native.ViewStyle => ({
  ...rowLook(first),
  flexDirection: "row",
  alignItems: "center",
  gap: space[3],
  minHeight: compact ? layout.touchTarget : 60,
  paddingVertical: space[compact ? 2 : 3]
})

export const DataList = <M, R = never>(
  h: Native.Tags<M>,
  o: DataListOptions<M>,
  rows: ReadonlyArray<DataListRow<Native.NoTextInput<M, R>>>
) => {
  const compact = o.compact === true
  const list = h.view.props({ role: "list", accessibilityLabel: o.label })
  if (o.loading === true) {
    return list.style(rowsLook).children(
      Announce(h, { text: "Loading" }),
      loadingRows.map((key, i) =>
        h.view
          .key(key)
          .style({
            ...rowStyle(compact, i === 0),
            flexDirection: "column",
            alignItems: "stretch",
            justifyContent: "center"
          })
          .children(Skeleton(h, { role: "small", lines: compact ? 1 : 2 }))
      )
    )
  }
  return Stack(h, { gap: 4 }).children(
    list.style(rows.length > 0 ? rowsLook : {}).children(
      rows.map(({ act, detail, ends, go, href, key, lead, meta, title }, i) => {
        const words = stack(h.view, { gap: 0 })
          .style({ flexGrow: 1, flexShrink: 1 })
          .children(
            Text(h, { role: "label" }).children(title),
            detail !== undefined && Text(h, { role: "small", tone: "muted" }).children(detail),
            meta !== undefined && h.view.style({ paddingTop: space[1] }).children(meta),
            // Beside a button there's no room for them, so they go under the words.
            go !== undefined && ends?.map((cell, at) => h.view.key(`end-${at}`).children(cell))
          )
        const end =
          ends !== undefined &&
          stack(h.view, { gap: 1, align: "end" }).children(
            ends.map((cell, at) => h.view.key(`end-${at}`).children(cell))
          )
        const row = h.view.key(key).prop("role", "listitem")
        const look = rowStyle(compact, i === 0)
        if (go !== undefined) {
          return row.children(
            KitLink(h, { href: go.href, props: { pressedStyle } })
              .props({ accessible: true, accessibilityLabel: go.name })
              .style(look)
              .children(lead, words, NavLink(h, goLink(go)).prop("accessible", false))
          )
        }
        if (href === undefined) return row.style(look).children(lead, words, end, act)
        const link = KitLink(h, { href, props: { pressedStyle } }).prop("accessible", true)
        if (act === undefined) return row.children(link.style(look).children(lead, words, end))
        // Its own press stays beside the link, where a thumb can't take one for the other.
        const { borderTopColor, borderTopWidth, paddingHorizontal, ...inside } = look
        return row
          .style({
            flexDirection: "row",
            alignItems: "center",
            paddingRight: paddingHorizontal,
            borderTopColor,
            borderTopWidth
          })
          .children(
            link.style({ ...inside, flexGrow: 1, flexShrink: 1, paddingHorizontal }).children(lead, words, end),
            act
          )
      })
    ),
    o.more !== undefined && Pressable(h, moreButton(o.more))
  )
}
