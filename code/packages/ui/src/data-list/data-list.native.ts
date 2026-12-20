import type { Native } from "@effect/ui-native"
import { Link as KitLink } from "@effect/ui-native/kit/Link"
import { Announce, Pressable, Skeleton, Stack, stack, Text } from "@tutor/design-system/native"
import { color, pressedStyle } from "@tutor/design-system/native/theme"
import { layout, space } from "@tutor/design-system/tokens"
import { type DataListOptions, type DataListRow, loadingRows, moreButton } from "./data-list.logic.ts"

const rowStyle = (compact: boolean): Native.ViewStyle => ({
  flexDirection: "row",
  alignItems: "center",
  justifyContent: "space-between",
  gap: space[4],
  minHeight: compact ? layout.touchTarget : 56,
  paddingVertical: space[2],
  borderTopWidth: 1,
  borderTopColor: color.line
})

export const DataList = <M, R = never>(
  h: Native.Tags<M>,
  o: DataListOptions<M>,
  rows: ReadonlyArray<DataListRow<Native.NoTextInput<M, R>>>
) => {
  const compact = o.compact === true
  const list = h.view.props({ role: "list", accessibilityLabel: o.label })
  // The last row's hairline, as on the web.
  const closed = { borderBottomWidth: 1, borderBottomColor: color.line }
  if (o.loading === true) {
    return list.children(
      Announce(h, { text: "Loading" }),
      loadingRows.map((key) =>
        h.view
          .key(key)
          .style({ ...rowStyle(compact), flexDirection: "column", alignItems: "stretch", justifyContent: "center" })
          .children(Skeleton(h, { role: "small", lines: compact ? 1 : 2 }))
      )
    )
  }
  return Stack(h, { gap: 4 }).children(
    list.style(rows.length > 0 ? closed : {}).children(
      rows.map(({ detail, ends, href, key, title }) => {
        const words = stack(h.view, { gap: 0 })
          .style({ flexShrink: 1 })
          .children(
            Text(h, { role: "label" }).children(title),
            detail !== undefined && Text(h, { role: "small", tone: "muted" }).children(detail)
          )
        const end =
          ends !== undefined &&
          stack(h.view, { gap: 1, align: "end" }).children(ends.map((cell, i) => h.view.key(`end-${i}`).children(cell)))
        return href === undefined
          ? h.view.key(key).prop("role", "listitem").style(rowStyle(compact)).children(words, end)
          : h.view
              .key(key)
              .prop("role", "listitem")
              .children(
                KitLink(h, { href, props: { pressedStyle } })
                  .prop("accessible", true)
                  .style(rowStyle(compact))
                  .children(words, end)
              )
      })
    ),
    o.more !== undefined && Pressable(h, moreButton(o.more))
  )
}
