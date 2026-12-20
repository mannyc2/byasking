import { box, Pressable, row, Row, Stack, Text } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import { leaseButtons, type LeaseNoticeOptions, leaseWords } from "./lease-notice.logic.ts"

export const LeaseNotice = <M>(h: Html.H<M>, o: LeaseNoticeOptions<M>) => {
  const { body, title } = leaseWords(o.holder)
  const { takeOver, watch } = leaseButtons(o)
  return box(row(h.div, { gap: 4, justify: "between", wrap: true }), { pad: 4, surface: "sunken", radius: 2 }).children(
    Stack(h, { gap: 1 }).children(
      Text(h, { role: "label" }).children(title),
      Text(h, { role: "small", tone: "quiet" }).children(body)
    ),
    Row(h, { gap: 2 }).children(Pressable(h, watch), Pressable(h, takeOver))
  )
}
