import type { Native } from "@effect/ui-native"
import { Icon, Row, Stack, Text } from "@tutor/design-system/native"
import { checkListLines, type CheckListOptions } from "./check-list.logic.ts"

export const CheckList = <M>(h: Native.Tags<M>, o: CheckListOptions) =>
  Stack(h, { gap: 2 })
    .prop("role", "list")
    .children(
      checkListLines(o).map(({ icon, words }) =>
        Row(h, { gap: 3, align: "start" })
          .key(words)
          .prop("role", "listitem")
          .children(Icon(h, { name: icon, tone: "quiet" }), Text(h).style({ flexShrink: 1 }).children(words))
      )
    )
