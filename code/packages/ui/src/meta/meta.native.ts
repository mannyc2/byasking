import type { Native } from "@effect/ui-native"
import { Icon, Row, Span } from "@tutor/design-system/native"
import { space } from "@tutor/design-system/tokens"
import type { MetaItem } from "./meta.logic.ts"

export const Meta = <M>(h: Native.Tags<M>, items: ReadonlyArray<MetaItem>) =>
  Row(h, { gap: 4, wrap: true })
    .style({ rowGap: space[1] })
    .prop("role", "list")
    .children(
      items.map(({ icon, label, words }) =>
        Row(h, { gap: 1 })
          .key(`${label ?? ""}:${words}`)
          .props({ accessible: true, accessibilityLabel: label === undefined ? words : `${label} ${words}` })
          .children(
            icon !== undefined && Icon(h, { name: icon, role: "small", tone: "muted" }),
            Span(h, { role: "small", tone: "quiet" }).children(words)
          )
      )
    )
