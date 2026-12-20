import { Box, Heading, Pressable, Row, Stack, Text } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import { versionActions, type VersionNoticeOptions, versionTitle } from "./version-notice.logic.ts"

export const VersionNotice = <M>(h: Html.H<M>, o: VersionNoticeOptions<M>) =>
  Box(h, { pad: 5, line: true, radius: 2 })
    .attrs({ role: "region", "aria-label": versionTitle })
    .children(
      Stack(h, { gap: 4 }).children(
        Stack(h, { gap: 2 }).children(
          Heading(h, 3).children(versionTitle),
          o.changes.length > 0 &&
            h.ul
              .class("c-version-changes")
              .attr("aria-label", "What changed")
              .children(o.changes.map((change) => h.li.key(change).children(Text(h).children(change)))),
          o.kept !== undefined && Text(h, { tone: "quiet" }).children(o.kept)
        ),
        Row(h, { gap: 2, wrap: true }).children(
          versionActions(o).map((action) => Pressable(h, action).key(action.emphasis ?? "switch"))
        )
      )
    )
