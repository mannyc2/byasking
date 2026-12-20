import type { Native } from "@effect/ui-native"
import { Announce, Facts, Icon, NavLink, Row, Sheet, Skeleton, Stack, Text } from "@tutor/design-system/native"
import { NOT_SHARED } from "../citation/citation.logic.ts"
import { Citation } from "../citation/citation.native.ts"
import { Passage } from "../passage/passage.native.ts"
import { sourceFacts } from "../source-list/source-list.logic.ts"
import { sourcesSheet, type SourcesSheetOptions } from "./sources-sheet.logic.ts"

export const SourcesSheet = <M>(h: Native.Tags<M>, o: SourcesSheetOptions<M>) => {
  const { reader, sheet } = sourcesSheet(o)
  return Sheet(
    h,
    sheet,
    o.state === "loading"
      ? h.view.children(Announce(h, { text: "Loading" }), Skeleton(h, { role: "reading", lines: 5 }))
      : Stack(h, { gap: 6 }).children(
          Facts(h, { layout: "columns" }, sourceFacts(o.details)),
          o.passage === undefined
            ? Row(h, { gap: 2, align: "start" }).children(
                Icon(h, { name: "lock" }),
                Text(h, { tone: "quiet" }).children(NOT_SHARED)
              )
            : Passage(h, { ...o.passage, extent: "excerpt" }),
          o.cited !== undefined &&
            o.cited.length > 0 &&
            Stack(h, { gap: 2 }).children(
              Text(h, { role: "label" }).children("Also cited here"),
              Row(h, { gap: 2, wrap: true }).children(o.cited.map((citation) => Citation(h, citation)))
            ),
          reader !== undefined && Row(h).children(NavLink(h, reader))
        )
  )
}
