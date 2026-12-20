import type { Native } from "@effect/ui-native"
import { Box, Heading, Pressable, Row, Stack, Text } from "@tutor/design-system/native"
import { versionActions, type VersionNoticeOptions, versionTitle } from "./version-notice.logic.ts"

export const VersionNotice = <M>(h: Native.Tags<M>, o: VersionNoticeOptions<M>) =>
  Box(h, { pad: 5, line: true, radius: 2 }).children(
    Stack(h, { gap: 4 }).children(
      Stack(h, { gap: 2 }).children(
        Heading(h, 3).children(versionTitle),
        o.changes.length > 0 &&
          Stack(h, { gap: 1 })
            .props({ role: "list", accessibilityLabel: "What changed" })
            .children(o.changes.map((change) => Text(h).key(change).prop("role", "listitem").children(change))),
        o.kept !== undefined && Text(h, { tone: "quiet" }).children(o.kept)
      ),
      Row(h, { gap: 2, wrap: true }).children(
        versionActions(o).map((action) => Pressable(h, action).key(action.emphasis ?? "switch"))
      )
    )
  )
