import type { OpenTui } from "@effect/ui-opentui"
import { timeWords } from "@tutor/design-system/options"
import { NavLink, Pressable, Stack, Text } from "@tutor/design-system/tui"
import { exportAction, exportIntro, type DataExportOptions, exportWords } from "./data-export.logic.ts"

/** When the words end on a time, the time is part of the sentence. */
const until = <M>(o: DataExportOptions<M>): string => {
  switch (o.state._tag) {
    case "Ready":
      return ` ${timeWords({ at: o.state.expiresAt, now: o.now })}.`
    case "Limited":
      return ` ${timeWords({ at: o.state.until, now: o.now })}.`
    default:
      return ""
  }
}

export const DataExport = <M>(h: OpenTui.Tags<M>, o: DataExportOptions<M>) => {
  const words = exportWords(o.state)
  const action = exportAction(o)
  return Stack(h, { gap: 4 }).children(
    Text(h, { tone: "quiet" }).children(exportIntro),
    words !== undefined && Text(h).children(words, until(o)),
    action._tag === "Download" ? NavLink(h, action.link) : Pressable(h, action.press)
  )
}
