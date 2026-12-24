import type { Native } from "@effect/ui-native"
import { Announce, Icon, Row, Text } from "@tutor/design-system/native"
import { color } from "@tutor/design-system/native/theme"
import { radius, space } from "@tutor/design-system/tokens"
import { statusIcon, type StatusLineOptions } from "./status-line.logic.ts"

export const StatusLine = <M>(h: Native.Tags<M>, o: StatusLineOptions) =>
  Row(h, { gap: 3, align: "start" })
    .style({
      paddingHorizontal: space[4],
      paddingVertical: space[3],
      backgroundColor: color.sunken,
      borderRadius: radius[2],
      borderCurve: "continuous"
    })
    .children(
      Icon(h, { name: statusIcon(o) }),
      Text(h).style({ flexShrink: 1 }).children(o.words),
      o.silent !== true && Announce(h, { key: o.words, text: o.words, urgent: o.tone !== "news" })
    )
