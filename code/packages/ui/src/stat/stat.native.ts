import type { Native } from "@effect/ui-native"
import { Row, Span, Stack } from "@tutor/design-system/native"
import { space } from "@tutor/design-system/tokens"
import { type StatOptions, statWords } from "./stat.logic.ts"

export const Stats = <M>(h: Native.Tags<M>, stats: ReadonlyArray<StatOptions>) =>
  Row(h, { gap: 8, align: "start", wrap: true })
    .style({ rowGap: space[3] })
    .children(
      stats.map((stat) =>
        Stack(h, { gap: 0 })
          .key(stat.label)
          .props({ accessible: true, accessibilityLabel: statWords(stat) })
          .children(
            Span(h, { role: "title", numeric: true }).children(stat.value),
            Span(h, { role: "small", tone: "muted" }).children(stat.label)
          )
      )
    )
