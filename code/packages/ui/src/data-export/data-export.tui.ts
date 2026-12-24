import type { OpenTui } from "@effect/ui-opentui"
import { Pressable, Stack, Text } from "@tutor/design-system/tui"
import { exportButton, exportIntro, type DataExportOptions, exportWords } from "./data-export.logic.ts"

export const DataExport = <M>(h: OpenTui.Tags<M>, o: DataExportOptions<M>) => {
  const words = exportWords(o.state)
  return Stack(h, { gap: 4 }).children(
    Text(h, { tone: "quiet" }).children(exportIntro),
    words !== undefined && Text(h).children(words),
    Pressable(h, exportButton(o))
  )
}
