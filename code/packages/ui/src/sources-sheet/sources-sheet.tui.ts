import type { OpenTui } from "@effect/ui-opentui"
import { Facts, Icon, NavLink, Row, Sheet, Skeleton, Stack, Text } from "@tutor/design-system/tui"
import { NOT_SHARED } from "../citation/citation.logic.ts"
import { Citation } from "../citation/citation.view.ts"
import { Passage } from "../passage/passage.tui.ts"
import { sourceFacts } from "../source-list/source-list.logic.ts"
import { sourcesSheet, type SourcesSheetOptions } from "./sources-sheet.logic.ts"
import { tuiKit } from "../kit/kit.tui.ts"

export const SourcesSheet = <M>(h: OpenTui.Tags<M>, o: SourcesSheetOptions<M>) => {
  const { reader, sheet } = sourcesSheet(o)
  return Sheet(
    h,
    sheet,
    o.state === "loading"
      ? Skeleton(h, { lines: 5 })
      : Stack(h, { gap: 4 }).children(
          Facts(h, { layout: "columns" }, sourceFacts(o.details)),
          o.passage === undefined
            ? Row(h, { gap: 2, align: "start" }).children(
                Icon(h, { name: "lock" }),
                Text(h, { tone: "quiet" }).children(NOT_SHARED)
              )
            : Passage(h, { ...o.passage, extent: "excerpt" }),
          o.cited !== undefined &&
            o.cited.length > 0 &&
            Stack(h).children(
              Text(h, { role: "label" }).children("Also cited here"),
              o.cited.map((citation) => Citation(tuiKit(h), citation))
            ),
          reader !== undefined && NavLink(h, { key: `${o.key}:reader`, ...reader })
        )
  )
}
