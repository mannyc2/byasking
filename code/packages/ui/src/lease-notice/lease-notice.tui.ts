import type { OpenTui } from "@effect/ui-opentui"
import { Box, Pressable, Row, Stack, Text } from "@tutor/design-system/tui"
import { leaseButtons, type LeaseNoticeOptions, leaseWords } from "./lease-notice.logic.ts"

export const LeaseNotice = <M>(h: OpenTui.Tags<M>, o: LeaseNoticeOptions<M>) => {
  const { body, title } = leaseWords(o.holder)
  const { takeOver, watch } = leaseButtons(o)
  return Box(h, { pad: 4, line: true })
    .style({ flexShrink: 0 })
    .children(
      Stack(h, { gap: 3 }).children(
        Stack(h).children(Text(h, { role: "label" }).children(title), Text(h, { tone: "quiet" }).children(body)),
        Row(h, { gap: 2 }).children(Pressable(h, watch), Pressable(h, takeOver))
      )
    )
}
